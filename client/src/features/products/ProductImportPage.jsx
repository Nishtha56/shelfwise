import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Download, FileUp, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { createProducts } from '../../api/products.js';
import { PageHeader } from '../../components/ui.jsx';
import { categoryLabel, FALLBACK_CATEGORY, formatDate, formatMoney } from '../../utils/format.js';
import { MAX_ROWS, parseCsv, readProducts, template } from '../../utils/importProducts.js';

async function readFile(file) {
  if (/\.xlsx$/i.test(file.name)) {
    // Loaded only when needed. The single-thread version works with the site's security rules.
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    return readSheet(file).catch(() => {
      throw new Error('That Excel file could not be read.');
    });
  }
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text());
  throw new Error('Choose an Excel (.xlsx) or CSV file.');
}

function downloadTemplate(categories) {
  // The mark at the start tells Excel the file is UTF-8.
  const url = URL.createObjectURL(new Blob(['\uFEFF', template(categories)], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'shelfwise-products.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export default function ProductImportPage() {
  const queryClient = useQueryClient();
  const { categories } = useOutletContext().user;
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(0);

  const open = async (chosen) => {
    if (!chosen) return;
    setError(null);
    setAdded(0);
    setFile(null);
    try {
      setFile({ name: chosen.name, rows: readProducts(await readFile(chosen), categories) });
    } catch (err) {
      setError(err.message);
    }
  };

  const good = file?.rows.filter((r) => r.errors.length === 0) ?? [];
  const bad = (file?.rows.length ?? 0) - good.length;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { count } = await createProducts(good.map((r) => r.product));
      setAdded(count);
      setFile(null);
      for (const key of ['products', 'dashboard']) queryClient.invalidateQueries({ queryKey: [key] });
    } catch (err) {
      setError(err.message);
      // "products.3.sku" is the fourth product that was sent.
      const problems = new Map();
      for (const { field, message } of err.details ?? []) {
        const row = good[Number(field.split('.')[1])];
        if (row) problems.set(row.line, [...(problems.get(row.line) ?? []), message]);
      }
      setFile((f) => ({ ...f, rows: f.rows.map((r) => ({ ...r, errors: problems.get(r.line) ?? r.errors })) }));
    }
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader icon={Upload} title="Bulk upload" note={`Add up to ${MAX_ROWS} products from one file`}>
        <button type="button" className="btn-plain" onClick={() => downloadTemplate(categories)}>
          <Download aria-hidden="true" className="size-4" />
          Download template
        </button>
      </PageHeader>

      {added > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-linear-to-r from-emerald-800 to-teal-700 p-4 text-white shadow-md"
        >
          <CircleCheck aria-hidden="true" className="size-8" />
          <p className="mr-auto font-semibold">
            {added} {added === 1 ? 'product' : 'products'} added
          </p>
          <Link className="btn-plain border-transparent text-slate-900" to="/products?sort=newest">
            See them
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">
          {error}
        </p>
      )}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          open(e.dataTransfer.files[0]);
        }}
        className={`grid cursor-pointer justify-items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition focus-within:outline-2 focus-within:outline-emerald-700 ${dragging ? 'border-emerald-600 bg-emerald-100' : 'border-emerald-600/40 bg-white hover:bg-emerald-50'}`}
      >
        <FileUp aria-hidden="true" className="size-10 text-emerald-700" />
        <span className={`font-semibold ${file ? 'normal-case' : ''}`}>
          {file ? file.name : 'Choose a file, or drop it here'}
        </span>
        <span className="text-sm text-slate-600">
          Excel (<span className="normal-case">.xlsx</span>) or CSV. Name, SKU, cost price and selling price are required.
        </span>
        <input
          type="file"
          accept=".xlsx,.csv"
          className="sr-only"
          disabled={saving}
          onChange={(e) => {
            open(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </label>

      {file && (
        <section aria-label="Preview" className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto">
              <strong>{good.length}</strong> ready to add
              {bad > 0 && (
                <span className="text-red-700">
                  , <strong>{bad}</strong> with problems, which will be left out
                </span>
              )}
            </p>
            <button type="button" className="btn" disabled={saving || good.length === 0} onClick={save}>
              {saving ? 'Adding…' : `Add ${good.length} ${good.length === 1 ? 'product' : 'products'}`}
            </button>
          </div>
          <div className="card max-h-[32rem] overflow-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-100">
                <tr>
                  {['Row', 'Name', 'SKU', 'Category', 'Cost', 'Price', 'Discount', 'Stock', 'Expiry', 'Check'].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {file.rows.map(({ line, product: p, errors }) => (
                  <tr key={line} className={`border-t border-slate-100 ${errors.length ? 'bg-red-50' : ''}`}>
                    <td className="px-3 py-2 text-slate-600">{line}</td>
                    <td className="px-3 py-2 font-medium">{p.name}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{p.sku}</td>
                    <td className="px-3 py-2">{categoryLabel(p.category || FALLBACK_CATEGORY)}</td>
                    <td className="px-3 py-2">{p.costPaise === undefined ? '' : formatMoney(p.costPaise)}</td>
                    <td className="px-3 py-2">{p.sellPaise === undefined ? '' : formatMoney(p.sellPaise)}</td>
                    <td className="px-3 py-2">{p.discountPercent ?? 0}%</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {p.openingStock ?? 0} {p.unit ?? 'pcs'}
                    </td>
                    <td className="px-3 py-2">{formatDate(p.expiryDate)}</td>
                    <td className="min-w-48 px-3 py-2">
                      {errors.length ? (
                        <span className="text-red-800">{errors.join('. ')}</span>
                      ) : (
                        <span className="font-medium text-emerald-800">Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
