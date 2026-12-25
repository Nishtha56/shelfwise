import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { archiveProduct, getProduct, listMovements } from '../../api/products.js';
import { EmptyState, ErrorState, Loading, Pagination } from '../../components/ui.jsx';
import { formatDate, formatDateTime, formatMoney } from '../../utils/format.js';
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
      <ul className="card divide-y">
        {history.data.data.map((m) => (
          <li key={m._id} className="py-2">
            <strong>
              {m.type === 'IN' ? '+' : '−'}
              {m.quantity}
            </strong>{' '}
            {m.reason}, {m.quantityAfter} left
            <span className="block text-sm text-gray-600">
              {formatDateTime(m.createdAt)}
              {m.note && `: ${m.note}`}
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
  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id) });

  if (product.isPending) return <Loading />;
  if (!product.data) return <ErrorState error={product.error} onRetry={product.refetch} />;
  const p = product.data;

  const archive = async () => {
    if (!window.confirm(`Archive ${p.name}?`)) return;
    try {
      await archiveProduct(id);
    } catch (error) {
      window.alert(error.message);
      return;
    }
    queryClient.removeQueries({ queryKey: ['products'] });
    queryClient.removeQueries({ queryKey: ['dashboard'] });
    navigate('/products');
  };

  const details = [
    ['In stock', `${p.quantity} ${p.unit}${p.quantity <= p.reorderLevel ? ' (Low)' : ''}`],
    ['SKU', p.sku],
    ['Category', p.category],
    ['Cost price', formatMoney(p.costPaise)],
    ['Selling price', formatMoney(p.sellPaise)],
    ['Reorder level', p.reorderLevel],
    ['Expiry date', formatDate(p.expiryDate)],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="title mr-auto">{p.name}</h1>
        <Link className="btn-plain" to={`/products/${id}/edit`}>
          Edit
        </Link>
        <button type="button" className="btn-plain" onClick={archive}>
          Archive
        </button>
      </div>
      <dl className="card grid grid-cols-2 gap-4 sm:grid-cols-4">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2">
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
      <h2 className="text-xl font-semibold">History</h2>
      <History key={id} id={id} />
    </div>
  );
}
