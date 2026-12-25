import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router';
import { getBill } from '../../api/bills.js';
import { ErrorState, Loading } from '../../components/ui.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';

export default function BillDetails() {
  const { id } = useParams();
  const { user } = useOutletContext();
  const bill = useQuery({ queryKey: ['bills', 'one', id], queryFn: () => getBill(id) });

  if (bill.isPending) return <Loading />;
  if (!bill.data) return <ErrorState error={bill.error} onRetry={bill.refetch} />;
  const b = bill.data;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <article className="card p-6 print:border-0 print:shadow-none">
        <header className="border-b border-dashed border-slate-300 pb-3 text-center">
          <h1 className="text-xl font-bold">{user.shopName}</h1>
          <p className="text-sm text-slate-600">
            Bill #{b.number} · {formatDateTime(b.createdAt)}
          </p>
          {b.customerName && <p className="text-sm">Customer: {b.customerName}</p>}
        </header>
        <table className="my-3 w-full text-left text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="py-1 font-medium">Item</th>
              <th className="text-right font-medium">Qty</th>
              <th className="text-right font-medium">Price</th>
              <th className="text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {b.items.map((i) => (
              <tr key={i.product}>
                <td className="py-1">{i.name}</td>
                <td className="text-right">{i.quantity}</td>
                <td className="text-right">{formatMoney(i.pricePaise)}</td>
                <td className="text-right">{formatMoney(i.totalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="space-y-1 border-t border-dashed border-slate-300 pt-3">
          {[
            ['Total', formatMoney(b.totalPaise), 'text-xl font-bold'],
            ['Cash received', formatMoney(b.cashPaise), ''],
            ['Change returned', formatMoney(b.changePaise), ''],
          ].map(([label, value, style]) => (
            <div key={label} className={`flex justify-between ${style}`}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-center text-sm text-slate-500">Paid in cash. Thank you!</p>
      </article>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <button type="button" className="btn-plain" onClick={() => window.print()}>
          Print
        </button>
        <Link className="btn-plain" to="/bills">
          All bills
        </Link>
        <Link className="btn" to="/billing">
          New bill
        </Link>
      </div>
    </div>
  );
}
