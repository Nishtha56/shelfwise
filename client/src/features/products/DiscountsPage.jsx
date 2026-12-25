import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent } from 'lucide-react';
import { useEffect, useState } from 'react';
import { listProducts, updateProduct } from '../../api/products.js';
import { EmptyState, ErrorState, Loading, PageHeader, Pagination, SearchInput } from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { discountedPrice, formatMoney } from '../../utils/format.js';

function DiscountRow({ product: p }) {
  const queryClient = useQueryClient();
  const current = p.discountPercent ?? 0;
  const [value, setValue] = useState(current ? String(current) : '');
  const [state, setState] = useState({});

  const percent = Number(value || 0);
  const valid = /^\d{0,3}$/.test(value) && percent <= 100;
  const price = valid ? discountedPrice(p.sellPaise, percent) : p.sellPaise;

  const save = async (next) => {
    setState({ saving: true });
    try {
      await updateProduct(p._id, { discountPercent: next });
      setValue(next ? String(next) : '');
      await Promise.all([['products'], ['product', p._id]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      setState({ saved: true });
    } catch (error) {
      setState({ error: error.message });
    }
  };

  return (
    <li className="p-4">
      <form
        noValidate
        className="flex flex-wrap items-center gap-x-4 gap-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save(percent);
        }}
      >
        <CategoryIcon category={p.category} />
        <div className="min-w-32 flex-1">
          <p className="font-semibold">{p.name}</p>
          <p className="text-xs text-slate-600">{p.sku}</p>
        </div>
        <p className="w-28 sm:text-right">
          {percent > 0 && valid && <s className="mr-2 text-sm text-slate-500">{formatMoney(p.sellPaise)}</s>}
          <span className="block font-bold text-emerald-800">{formatMoney(price)}</span>
        </p>
        <div className="flex items-center gap-2">
          <input
            className="input w-20 text-right"
            inputMode="numeric"
            placeholder="0"
            maxLength={3}
            aria-label={`Discount percent for ${p.name}`}
            aria-invalid={!valid}
            value={value}
            onChange={(e) => {
              setValue(e.target.value.trim());
              setState({});
            }}
          />
          <span aria-hidden="true">%</span>
          <button type="submit" className="btn" disabled={!valid || state.saving || percent === current}>
            Save
          </button>
          <button
            type="button"
            className="btn-plain"
            aria-label={`Remove discount from ${p.name}`}
            disabled={state.saving || current === 0}
            onClick={() => save(0)}
          >
            Remove
          </button>
        </div>
      </form>
      <p role="status" className="text-right text-sm">
        {!valid && <span className="text-red-700">Enter a whole number from 0 to 100</span>}
        {state.error && <span className="text-red-700">{state.error}</span>}
        {state.saved && <span className="font-medium text-emerald-800">Saved</span>}
        {valid && percent > 0 && price < p.costPaise && (
          <span className="ml-2 text-amber-800">Below the cost price of {formatMoney(p.costPaise)}</span>
        )}
      </p>
    </li>
  );
}

export default function DiscountsPage() {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState({ search: '', status: 'all', page: 1 });

  useEffect(() => {
    const timer = setTimeout(() => setFilter((f) => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const query = { ...filter, limit: 20 };
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => listProducts(query),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <PageHeader icon={BadgePercent} title="Discounts" note="Set a percentage off. New bills use it straight away." />
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-56 flex-1">
          <SearchInput label="Search name or SKU" value={text} onChange={setText} />
        </div>
        <div role="group" aria-label="Show" className="flex gap-1 rounded-full bg-slate-200/70 p-1">
          {[
            ['all', 'All products'],
            ['discounted', 'On discount'],
          ].map(([status, label]) => (
            <button
              key={status}
              type="button"
              aria-pressed={filter.status === status}
              onClick={() => setFilter((f) => ({ ...f, status, page: 1 }))}
              className="cursor-pointer rounded-full px-3 py-1 text-sm font-medium text-slate-700 aria-pressed:bg-white aria-pressed:text-emerald-900 aria-pressed:shadow-sm"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {products.isPending && <Loading />}
      {products.isError && !products.data && <ErrorState error={products.error} onRetry={products.refetch} />}
      {products.data?.data.length === 0 && (
        <EmptyState>{filter.status === 'discounted' ? 'No products are on discount.' : 'No products found.'}</EmptyState>
      )}
      {products.data?.data.length > 0 && (
        <ul className="card divide-y divide-slate-100 p-0">
          {products.data.data.map((p) => (
            <DiscountRow key={p._id} product={p} />
          ))}
        </ul>
      )}
      {products.data && products.data.meta.total > products.data.meta.limit && (
        <Pagination meta={products.data.meta} onPage={(page) => setFilter((f) => ({ ...f, page }))} />
      )}
    </div>
  );
}
