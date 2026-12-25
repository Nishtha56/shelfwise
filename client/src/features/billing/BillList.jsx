import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { listBills } from '../../api/bills.js';
import { EmptyState, ErrorState, Loading, Pagination } from '../../components/ui.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';

export default function BillList() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const bills = useQuery({ queryKey: ['bills', page], queryFn: () => listBills(page), placeholderData: keepPreviousData });

  if (bills.isPending) return <Loading />;
  if (!bills.data) return <ErrorState error={bills.error} onRetry={bills.refetch} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="title">Bills</h1>
        <Link className="btn" to="/billing">
          New bill
        </Link>
      </div>
      {bills.data.meta.total === 0 ? (
        <EmptyState>No bills yet. Your sales will be listed here.</EmptyState>
      ) : (
        <>
          <ul className="card divide-y divide-slate-100 p-0">
            {bills.data.data.map((b) => (
              <li key={b._id}>
                <Link className="flex items-center gap-3 p-4 hover:bg-slate-50" to={`/bills/${b._id}`}>
                  <span className="font-bold">#{b.number}</span>
                  <span className="min-w-0">
                    <span className="block truncate">{b.customerName || 'Walk-in customer'}</span>
                    <span className="block text-sm text-slate-500">
                      {formatDateTime(b.createdAt)} · {b.items.length} {b.items.length === 1 ? 'product' : 'products'}
                    </span>
                  </span>
                  <span className="ml-auto font-semibold">{formatMoney(b.totalPaise)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={bills.data.meta} onPage={(n) => setParams({ page: String(n) })} />
        </>
      )}
    </div>
  );
}
