import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listProducts } from '../../api/products.js';
import { EmptyState, ErrorState, Loading, Pagination } from '../../components/ui.jsx';
import { CATEGORIES, formatMoney } from '../../utils/format.js';
import { isExpired, useCart } from './cart.js';
import Checkout from './Checkout.jsx';

function ProductTile({ product, inCart, onAdd }) {
  const expired = isExpired(product);
  const left = product.quantity - inCart;
  return (
    <button
      type="button"
      disabled={expired || left <= 0}
      onClick={() => onAdd(product)}
      className="card flex cursor-pointer flex-col items-start gap-1 p-3 text-left transition hover:border-emerald-600 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:shadow-sm"
    >
      <span className="font-semibold leading-snug">{product.name}</span>
      <span className="text-xs text-slate-500">{product.sku}</span>
      <span className="mt-auto pt-2 text-lg font-bold text-emerald-800">{formatMoney(product.sellPaise)}</span>
      {expired ? (
        <span className="badge bg-red-100 text-red-800">Expired</span>
      ) : (
        <span className="text-xs text-slate-600">
          {product.quantity === 0 ? 'Out of stock' : `${left} ${product.unit} left`}
          {inCart > 0 && ` · ${inCart} in cart`}
        </span>
      )}
    </button>
  );
}

export default function BillingPage() {
  const cart = useCart();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState({ search: '', category: '', page: 1 });

  useEffect(() => {
    const timer = setTimeout(() => setFilter((f) => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const query = { ...filter, limit: 24 };
  if (!query.category) delete query.category;
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => listProducts(query),
    placeholderData: keepPreviousData,
  });
  const inCart = new Map(cart.lines.map((l) => [l.id, l.quantity]));

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_22rem]">
      <section aria-label="Products" className="min-w-0 space-y-3">
        <h1 className="title">New bill</h1>
        <input
          className="input"
          type="search"
          maxLength={100}
          aria-label="Search name or SKU"
          placeholder="Search name or SKU"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['', ...CATEGORIES].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={filter.category === c}
              onClick={() => setFilter((f) => ({ ...f, category: c, page: 1 }))}
              className="shrink-0 cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1 text-sm capitalize aria-pressed:border-emerald-700 aria-pressed:bg-linear-to-r aria-pressed:from-emerald-700 aria-pressed:to-teal-700 aria-pressed:text-white"
            >
              {c || 'All'}
            </button>
          ))}
        </div>

        {products.isPending && <Loading />}
        {products.isError && !products.data && <ErrorState error={products.error} onRetry={products.refetch} />}
        {products.data?.data.length === 0 && (
          <EmptyState>
            No products found. <Link className="underline" to="/products/new">Add a product</Link>
          </EmptyState>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {products.data?.data.map((p) => (
            <ProductTile key={p._id} product={p} inCart={inCart.get(p._id) ?? 0} onAdd={cart.add} />
          ))}
        </div>
        {products.data && products.data.meta.total > products.data.meta.limit && (
          <Pagination meta={products.data.meta} onPage={(page) => setFilter((f) => ({ ...f, page }))} />
        )}
      </section>

      <Checkout />

      {cart.lines.length > 0 && (
        <a href="#cart" className="btn fixed inset-x-4 bottom-4 z-10 justify-between lg:hidden">
          <span>View cart ({cart.lines.length})</span>
          <span>{formatMoney(cart.totalPaise)}</span>
        </a>
      )}
    </div>
  );
}
