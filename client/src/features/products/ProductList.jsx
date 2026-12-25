import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listProducts } from '../../api/products.js';
import { EmptyState, ErrorState, Field, Loading, Pagination } from '../../components/ui.jsx';
import { CATEGORIES, formatDate, formatMoney } from '../../utils/format.js';

export default function ProductList() {
  // Filters live in the URL, so refresh and Back work.
  const [params, setParams] = useSearchParams();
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

  const query = Object.fromEntries(params);
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => listProducts(query),
    placeholderData: keepPreviousData,
  });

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

  const filtered = Boolean(params.get('search') || params.get('category')) || !['all', null].includes(params.get('status'));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="title">Products</h1>
        <Link className="btn" to="/products/new">
          Add product
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Search name or SKU">
          <input className="input" type="search" maxLength={100} value={text} onChange={(e) => onSearch(e.target.value)} />
        </Field>
        {select('category', 'Category', [['', 'All categories'], ...CATEGORIES.map((c) => [c, c])])}
        {select('status', 'Status', [
          ['all', 'All'],
          ['low', 'Low stock'],
          ['expiring', 'Expiring soon'],
          ['expired', 'Expired'],
        ])}
        {select('sort', 'Sort by', [
          ['name', 'Name'],
          ['quantity', 'Quantity'],
          ['expiry', 'Expiry (no date first)'],
          ['newest', 'Newest'],
        ])}
      </div>

      {products.isPending && <Loading />}
      {products.isError && !products.data && <ErrorState error={products.error} onRetry={products.refetch} />}
      {products.data?.data.length === 0 && (
        <EmptyState>
          {filtered ? 'No products match these filters.' : 'No products here. Use "Add product" to create one.'}
        </EmptyState>
      )}
      {products.data?.data.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b text-sm text-slate-500">
                <th className="py-2 pr-3">Product</th>
                <th className="pr-3">Stock</th>
                <th className="pr-3">Price</th>
                <th>Expiry</th>
              </tr>
            </thead>
            <tbody>
              {products.data.data.map((p) => (
                <tr key={p._id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="py-2 pr-3">
                    <Link className="font-medium text-emerald-800 hover:underline" to={`/products/${p._id}`}>
                      {p.name}
                    </Link>
                    <span className="block text-xs text-gray-600">{p.sku}</span>
                  </td>
                  <td className="pr-3">
                    {p.quantity} {p.unit}
                    {p.quantity <= p.reorderLevel && (
                      <span className="badge ml-2 bg-amber-100 text-amber-900">Low</span>
                    )}
                  </td>
                  <td className="pr-3">{formatMoney(p.sellPaise)}</td>
                  <td>{formatDate(p.expiryDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {products.data && <Pagination meta={products.data.meta} onPage={(n) => setParam('page', String(n))} />}
    </div>
  );
}
