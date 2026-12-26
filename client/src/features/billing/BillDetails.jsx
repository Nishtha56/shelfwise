import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Printer } from 'lucide-react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router';
import { getBill } from '../../api/bills.js';
import { ErrorState, Loading } from '../../components/ui.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { isUpi, savedOn, thanks } from './cart.js';
import SendBill from './SendBill.jsx';

export default function BillDetails() {
  const { id } = useParams();
  const { state } = useLocation();
  const { user } = useOutletContext();
  const bill = useQuery({ queryKey: ['bills', 'one', id], queryFn: () => getBill(id) });

  if (bill.isPending) return <Loading />;
  if (!bill.data) return <ErrorState error={bill.error} onRetry={bill.refetch} />;
  const b = bill.data;
  const saved = savedOn(b.items);

  return (
    <div className="space-y-4">
      {state?.justSaved && (
        <div className="flex items-center gap-3 rounded-2xl bg-linear-to-r from-emerald-800 to-teal-700 p-4 text-white shadow-md print:hidden">
          <CircleCheck aria-hidden="true" className="size-8 shrink-0" />
          <div>
            <p className="font-semibold">Sale saved</p>
            <p className="text-sm text-emerald-50">Stock has been updated</p>
          </div>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_24rem] print:block">
        <article className="card p-6 print:border-0 print:shadow-none">
          <header className="border-b border-dashed border-slate-300 pb-3 text-center">
            <h1 className="text-xl font-bold">{user.shopName}</h1>
            {user.gstNumber && <p className="text-sm font-medium">GSTIN: {user.gstNumber}</p>}
            <p className="text-sm text-slate-600">
              Bill #{b.number} · {formatDateTime(b.createdAt)}
            </p>
            {b.customerName && <p className="text-sm">Customer: {b.customerName}</p>}
            {(b.customerPhone || b.customerEmail) && (
              <p className="text-sm break-words text-slate-600">
                <span className="normal-case">{[b.customerPhone, b.customerEmail].filter(Boolean).join(' · ')}</span>
              </p>
            )}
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
                  <td className="py-1">
                    {i.name}
                    {i.discountPercent > 0 && <span className="block text-xs text-slate-600">{i.discountPercent}% discount</span>}
                  </td>
                  <td className="text-right">{i.quantity}</td>
                  <td className="text-right">
                    {i.discountPercent > 0 && <s className="block text-xs text-slate-500">{formatMoney(i.listPaise)}</s>}
                    {formatMoney(i.pricePaise)}
                  </td>
                  <td className="text-right">{formatMoney(i.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-1 border-t border-dashed border-slate-300 pt-3">
            {[
              ...(saved > 0
                ? [
                    ['Price before discount', formatMoney(b.totalPaise + saved), 'text-sm'],
                    ['Discount', `−${formatMoney(saved)}`, 'text-sm'],
                  ]
                : []),
              ['Total', formatMoney(b.totalPaise), 'text-xl font-bold'],
              ...(isUpi(b)
                ? [['Paid by UPI', formatMoney(b.totalPaise), '']]
                : [
                    ['Cash received', formatMoney(b.cashPaise), ''],
                    ['Change returned', formatMoney(b.changePaise), ''],
                  ]),
            ].map(([label, value, style]) => (
              <div key={label} className={`flex justify-between ${style}`}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-center text-sm text-slate-500">
            {saved > 0 && <strong className="block text-slate-900">You saved {formatMoney(saved)}</strong>}
            {thanks(b)}
          </p>
        </article>
        <SendBill key={b._id} bill={b} shop={user} />
      </div>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <button type="button" className="btn-plain" onClick={() => window.print()}>
          <Printer aria-hidden="true" className="size-4" />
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
