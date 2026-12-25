import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { archiveProduct, getProduct, listMovements } from '../../api/products.js';
import { ConfirmDialog, EmptyState, ErrorState, Loading, Pagination } from '../../components/ui.jsx';
import { CategoryIcon } from '../../utils/categories.jsx';
import { categoryLabel, discountedPrice, formatDate, formatDateTime, formatMoney } from '../../utils/format.js';
import StockMovementForm from '../movements/StockMovementForm.jsx';

function History({ id }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['movements', id, page],
    queryFn: () => listMovements(id, page),
    placeholderData: keepPreviousData,
  });

  if (history.isPending) return <Loading />;
  if (!history.data) return <ErrorState error={history.error} onRetry={history.refetch} />;
  if (history.data.meta.total === 0) return <EmptyState>No stock changes yet. Use Stock in to add some.</EmptyState>;

  return (
    <>
      <ul className="card divide-y divide-slate-100">
        {history.data.data.map((m) => (
          <li key={m._id} className="flex items-center gap-3 py-2.5">
            <strong
              className={`grid h-10 min-w-12 place-items-center rounded-xl px-2 ${m.type === 'IN' ? 'bg-emerald-100 text-emerald-900' : 'bg-orange-100 text-orange-900'}`}
            >
              {m.type === 'IN' ? '+' : '−'}
              {m.quantity}
            </strong>
            <span>
              {m.reason}, {m.quantityAfter} left
              <span className="block text-sm text-gray-600">
                {formatDateTime(m.createdAt)}
                {m.note && `: ${m.note}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Pagination meta={history.data.meta} onPage={setPage} />
    </>
  );
}

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [type, setType] = useState('OUT');
  const [asking, setAsking] = useState(false);
  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id) });

  if (product.isPending) return <Loading />;
  if (!product.data) return <ErrorState error={product.error} onRetry={product.refetch} />;
  const p = product.data;

  const archive = async () => {
    await archiveProduct(id);
    queryClient.removeQueries({ queryKey: ['products'] });
    queryClient.removeQueries({ queryKey: ['dashboard'] });
    navigate('/products');
  };

  const details = [
    ['In stock', `${p.quantity} ${p.unit}${p.quantity <= p.reorderLevel ? ' (Low)' : ''}`],
    ['Category', categoryLabel(p.category)],
    ['Cost price', formatMoney(p.costPaise)],
    ['Selling price', formatMoney(p.sellPaise)],
    ...(p.discountPercent > 0
      ? [['Discount', `${p.discountPercent}%, sells at ${formatMoney(discountedPrice(p.sellPaise, p.discountPercent))}`]]
      : []),
    ['Reorder level', p.reorderLevel],
    ['Expiry date', formatDate(p.expiryDate)],
  ];

  return (
    <div className="space-y-4">
      {asking && (
        <ConfirmDialog
          title={`Archive ${p.name}?`}
          confirmLabel="Archive"
          busyLabel="Archiving…"
          onConfirm={archive}
          onClose={() => setAsking(false)}
        >
          It will be removed from your products and billing. Bills you already saved stay the same. You cannot undo this.
        </ConfirmDialog>
      )}
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-700 p-5 text-white shadow-lg">
        <CategoryIcon category={p.category} className="size-14 rounded-2xl" />
        <div className="mr-auto">
          <h1 className="title">{p.name}</h1>
          <p className="text-sm text-emerald-100">{p.sku}</p>
        </div>
        <Link className="btn-plain border-transparent text-slate-900" to={`/products/${id}/edit`}>
          <Pencil aria-hidden="true" className="size-4" />
          Edit
        </Link>
        <button type="button" className="btn-plain border-transparent text-slate-900" onClick={() => setAsking(true)}>
          <Archive aria-hidden="true" className="size-4" />
          Archive
        </button>
      </div>
      <dl className="card grid grid-cols-2 gap-4 sm:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {[
              ['IN', 'Stock in'],
              ['OUT', 'Stock out'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                className={type === value ? 'btn' : 'btn-plain'}
                onClick={() => setType(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <StockMovementForm key={`${id}-${type}`} productId={id} type={type} />
        </div>
        <section className="min-w-0 space-y-3">
          <h2 className="text-xl font-bold">History</h2>
          <History key={id} id={id} />
        </section>
      </div>
    </div>
  );
}
