import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Boxes, CalendarX2, ChevronRight, CircleCheck, Package, Plus, TrendingDown, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { getSummary, listProducts } from '../../api/products.js';
import {
  EmptyState,
  ErrorState,
  Field,
  FilterButton,
  KpiCards,
  Loading,
  PageHeader,
  Pagination,
  SearchInput,
} from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { categoryLabel, daysUntil, discountedPrice, formatLongDate, formatMoney } from '../../utils/format.js';
import AddProductPanel from './AddProductPanel.jsx';

function StockBadge({ product: p }) {
  const [label, style, dot] =
    p.quantity === 0
      ? ['Out of stock', 'bg-red-50 text-red-800', 'bg-red-600']
      : p.quantity <= p.reorderLevel
        ? ['Low', 'bg-amber-100 text-amber-900', 'bg-amber-600']
        : ['In stock', 'bg-emerald-50 text-emerald-800', 'bg-emerald-600'];
  return (
    <span className={`badge inline-flex items-center gap-1.5 whitespace-nowrap ${style}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

function Expiry({ date }) {
  if (!date) return <span className="text-sm text-slate-500">No expiry</span>;
  const days = daysUntil(date);
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  const [label, style] =
    days < 0
      ? [`Expired ${count} ago`, 'text-red-700']
      : days <= 30
        ? [days === 0 ? 'Expires today' : `${count} left`, 'text-amber-800']
        : [null, ''];
  return (
    <>
      <span className="block text-sm whitespace-nowrap">{formatLongDate(date)}</span>
      {label && <span className={`block text-xs font-semibold ${style}`}>{label}</span>}
    </>
  );
}

// The link covers the whole row, so a click anywhere opens the product.
function ProductRow({ product: p }) {
  return (
    <tr className="group relative transition hover:bg-emerald-50/60 has-focus-visible:bg-emerald-50">
      <td className="py-3.5 pr-3 pl-4 sm:pl-5">
        <div className="flex items-center gap-3">
          <CategoryIcon category={p.category} className="size-11 rounded-xl" />
          <div className="min-w-0">
            <Link
              className="font-semibold text-slate-900 group-hover:text-emerald-800 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-emerald-700"
              to={`/products/${p._id}`}
            >
              {p.name}
            </Link>
            <span className="block text-xs text-slate-500">{p.sku}</span>
            <div className="mt-1 sm:hidden">{p.expiryDate && <Expiry date={p.expiryDate} />}</div>
          </div>
        </div>
      </td>
      <td className="hidden pr-3 lg:table-cell">
        <span className="badge bg-slate-100 py-1 font-medium text-slate-700">{categoryLabel(p.category)}</span>
      </td>
      <td className="pr-3">
        <span className="mb-1 block font-semibold whitespace-nowrap">
          {p.quantity} {p.unit}
        </span>
        <StockBadge product={p} />
      </td>
      <td className="hidden pr-3 sm:table-cell">
        <Expiry date={p.expiryDate} />
      </td>
      <td className="pr-4 text-right">
        <span className="block font-bold text-slate-900">{formatMoney(discountedPrice(p.sellPaise, p.discountPercent))}</span>
        {p.discountPercent > 0 && (
          <span className="mt-0.5 flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
            <s className="text-xs text-slate-500">{formatMoney(p.sellPaise)}</s>
            <span className="badge bg-rose-100 whitespace-nowrap text-rose-800">{p.discountPercent}% off</span>
          </span>
        )}
      </td>
      <td className="hidden pr-4 sm:table-cell">
        <ChevronRight
          aria-hidden="true"
          className="size-5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-700"
        />
      </td>
    </tr>
  );
}

export default function ProductList() {
  const { user } = useOutletContext();
  // Filters live in the URL, so refresh and Back work.
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const urlSearch = params.get('search') ?? '';
  const [text, setText] = useState(urlSearch);
  const timer = useRef();

  const setParam = (key, value) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: key === 'search' });
  };

  useEffect(() => {
    setText(urlSearch);
    return () => clearTimeout(timer.current);
  }, [urlSearch]);

  const onSearch = (value) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setParam('search', value), 300);
  };

  // The add panel is in the URL too, so other pages can link straight to it.
  const { new: adding, ...query } = Object.fromEntries(params);
  const [added, setAdded] = useState(null);
  const withAdding = (value) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set('new', '1');
    else next.delete('new');
    return next;
  };
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => listProducts(query),
    placeholderData: keepPreviousData,
  });

  // Shared with the dashboard, so both always show the same numbers.
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: getSummary }).data;

  const select = (key, label, options) => (
    <Field label={label}>
      <select className="input" value={params.get(key) ?? options[0][0]} onChange={(e) => setParam(key, e.target.value)}>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </Field>
  );

  const active = Number(Boolean(params.get('category'))) + Number(!['all', null].includes(params.get('status')));
  const filtered = Boolean(params.get('search')) || active > 0;
  const clear = () => setParams(urlSearch ? { search: urlSearch } : {});

  return (
    <div className="space-y-4">
      <PageHeader icon={Package} title="Products" note="Prices, stock and expiry dates">
        <Link className="btn-plain" to="/products/import">
          <Upload aria-hidden="true" className="size-4" />
          Bulk upload
        </Link>
        <Link className="btn" to={`/products?${withAdding(true)}`}>
          <Plus aria-hidden="true" className="size-5" />
          Add product
        </Link>
      </PageHeader>
      {adding && <AddProductPanel onSaved={setAdded} onClose={() => setParams(withAdding(false), { replace: true })} />}
      {added && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-linear-to-r from-emerald-800 to-teal-700 p-4 text-white shadow-md"
        >
          <CircleCheck aria-hidden="true" className="size-6" />
          <p className="mr-auto font-semibold">{added.name} added</p>
          <Link className="btn-plain border-transparent text-slate-900" to={`/products/${added._id}`}>
            Open {added.name}
          </Link>
        </div>
      )}

      {summary && (
        <KpiCards
          cards={[
            ['Total products', summary.totalProducts, 'from-indigo-700 to-violet-800', Package, '/products'],
            ['Stock value', formatMoney(summary.stockValuePaise), 'from-sky-700 to-indigo-800', Boxes],
            ['Low stock', summary.lowStock, 'from-amber-700 to-orange-800', TrendingDown, '/products?status=low'],
            ['Expired', summary.expired, 'from-rose-700 to-red-800', CalendarX2, '/products?status=expired'],
          ]}
        />
      )}

      <div className="flex gap-3">
        <SearchInput label="Search name or SKU" value={text} onChange={onSearch} />
        <FilterButton open={open} count={active} onClick={() => setOpen(!open)} />
      </div>
      {open && (
        <section
          id="filters"
          aria-label="Filters"
          className="card grid grid-cols-2 items-start gap-3 sm:grid-cols-[repeat(3,1fr)_auto]"
        >
          {select('category', 'Category', [['', 'All categories'], ...user.categories.map((c) => [c, categoryLabel(c)])])}
          {select('status', 'Status', [
            ['all', 'All'],
            ['low', 'Low stock'],
            ['expiring', 'Expiring soon'],
            ['expired', 'Expired'],
            ['discounted', 'On discount'],
          ])}
          {select('sort', 'Sort by', [
            ['name', 'Name'],
            ['quantity', 'Quantity'],
            ['expiry', 'Expiry (no date first)'],
            ['newest', 'Newest'],
          ])}
          <button type="button" className="btn-plain mt-6" disabled={active === 0 && !params.get('sort')} onClick={clear}>
            Clear
          </button>
        </section>
      )}

      {products.isPending && <Loading />}
      {products.isError && !products.data && <ErrorState error={products.error} onRetry={products.refetch} />}
      {products.data?.data.length === 0 && (
        <EmptyState>
          {filtered ? 'No products match these filters.' : 'No products here. Use "Add product" to create one.'}
        </EmptyState>
      )}
      {products.data?.data.length > 0 && (
        <div className="card overflow-hidden p-0">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-linear-to-r from-emerald-50 to-teal-50 text-xs font-semibold tracking-wide text-emerald-950 uppercase">
                <th className="py-3.5 pr-3 pl-4 sm:pl-5">Product</th>
                <th className="hidden pr-3 lg:table-cell">Category</th>
                <th className="pr-3">Stock</th>
                <th className="hidden pr-3 sm:table-cell">Expiry</th>
                <th className="pr-4 text-right">Price</th>
                <th className="hidden w-12 sm:table-cell">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.data.data.map((p) => (
                <ProductRow key={p._id} product={p} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {products.data && <Pagination meta={products.data.meta} onPage={(n) => setParam('page', String(n))} />}
    </div>
  );
}
