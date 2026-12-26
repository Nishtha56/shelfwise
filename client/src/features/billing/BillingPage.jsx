import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { listProducts } from '../../api/products.js';
import { EmptyState, ErrorState, Loading, PageHeader, Pagination, SearchInput } from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { categoryLabel, discountedPrice, formatMoney } from '../../utils/format.js';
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
      className={`card group relative flex cursor-pointer flex-col items-start gap-1 p-3 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-emerald-600 enabled:hover:shadow-lg focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 ${inCart > 0 ? 'border-emerald-600 ring-2 ring-emerald-600/20' : ''}`}
    >
      <span className="mb-1 flex w-full items-start justify-between">
        <CategoryIcon category={product.category} className="size-12 rounded-xl" />
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-800 transition group-enabled:group-hover:bg-emerald-700 group-enabled:group-hover:text-white"
        >
          <Plus className="size-4" />
        </span>
      </span>
      <span className="font-semibold leading-snug">{product.name}</span>
      <span className="text-xs text-slate-500">{product.sku}</span>
      {product.discountPercent > 0 && <span className="badge bg-rose-100 text-rose-800">{product.discountPercent}% off</span>}
      <span className="mt-auto pt-2 text-lg font-bold text-emerald-800">
        {formatMoney(discountedPrice(product.sellPaise, product.discountPercent))}
        {product.discountPercent > 0 && (
          <s className="ml-2 text-sm font-normal text-slate-500">{formatMoney(product.sellPaise)}</s>
        )}
      </span>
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
  const { user } = useOutletContext();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState({ search: '', category: '', page: 1 });

  useEffect(() => {
    const timer = setTimeout(() => setFilter((f) => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);

  // On phones, the floating bar would cover the cart once it is on screen.
  const [cartVisible, setCartVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setCartVisible(entry.isIntersecting));
    observer.observe(document.getElementById('cart'));
    return () => observer.disconnect();
  }, []);

  const query = { ...filter, limit: 24 };
  if (!query.category) delete query.category;
  const products = useQuery({
    queryKey: ['products', query],
    queryFn: () => listProducts(query),
    placeholderData: keepPreviousData,
  });
  const inCart = new Map(cart.lines.map((l) => [l.id, l.quantity]));

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_21rem]">
      <section aria-label="Products" className="min-w-0 space-y-3">
        <PageHeader icon={ShoppingCart} title="New bill" note="Tap products to add them to the cart">
          <div className="w-full sm:w-72 2xl:w-96">
            <SearchInput label="Search name or SKU" value={text} onChange={setText} />
          </div>
        </PageHeader>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['', ...user.categories].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={filter.category === c}
              onClick={() => setFilter((f) => ({ ...f, category: c, page: 1 }))}
              className="shrink-0 cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1 text-sm aria-pressed:border-emerald-700 aria-pressed:bg-linear-to-r aria-pressed:from-emerald-700 aria-pressed:to-teal-700 aria-pressed:text-white"
            >
              {c ? categoryLabel(c) : 'All'}
            </button>
          ))}
        </div>

        {products.isPending && <Loading />}
        {products.isError && !products.data && <ErrorState error={products.error} onRetry={products.refetch} />}
        {products.data?.data.length === 0 && (
          <EmptyState>
            No products found.{' '}
            <Link className="underline" to="/products?new=1">
              Add a product
            </Link>
          </EmptyState>
        )}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.25rem,1fr))] gap-3">
          {products.data?.data.map((p) => (
            <ProductTile key={p._id} product={p} inCart={inCart.get(p._id) ?? 0} onAdd={cart.add} />
          ))}
        </div>
        {products.data && products.data.meta.total > products.data.meta.limit && (
          <Pagination meta={products.data.meta} onPage={(page) => setFilter((f) => ({ ...f, page }))} />
        )}
      </section>

      <Checkout />

      {cart.lines.length > 0 && !cartVisible && (
        <a href="#cart" className="btn fixed inset-x-4 bottom-20 z-10 justify-between lg:hidden">
          <span>View cart ({cart.lines.length})</span>
          <span>{formatMoney(cart.totalPaise)}</span>
        </a>
      )}
    </div>
  );
}
