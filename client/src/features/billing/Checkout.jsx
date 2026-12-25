import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { createBill } from '../../api/bills.js';
import { getProduct } from '../../api/products.js';
import { Field, FormError } from '../../components/ui.jsx';
import { formatMoney, toPaise } from '../../utils/format.js';
import { useCart } from './cart.js';

const NOTES = [100, 200, 500, 2000];

export default function Checkout() {
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cash, setCash] = useState('');
  const [customer, setCustomer] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  // The same cart keeps the same id, so retrying after a lost reply cannot bill twice.
  const attempt = useRef({});

  const total = cart.totalPaise;
  const validCash = /^\d{1,8}(\.\d{1,2})?$/.test(cash);
  const paid = validCash ? toPaise(cash) : 0;
  const change = paid - total;

  const completeSale = async (event) => {
    event.preventDefault();
    if (!validCash || change < 0) {
      setError({ message: 'Enter cash of at least the total' });
      return;
    }
    const items = cart.lines.map((l) => ({ productId: l.id, quantity: l.quantity }));
    const signature = JSON.stringify(items);
    if (attempt.current.signature !== signature) attempt.current = { signature, requestId: crypto.randomUUID() };

    setSaving(true);
    setError(null);
    try {
      const bill = await createBill({
        requestId: attempt.current.requestId,
        customerName: customer.trim() || undefined,
        items,
        cashPaise: paid,
        expectedTotalPaise: total,
      });
      cart.clear();
      navigate(`/bills/${bill._id}`);
    } catch (err) {
      setError(err);
      // Stock or a price may have changed since the product was added.
      if (err.status === 409 || err.status === 404) {
        const latest = await Promise.all(
          cart.lines.map((l) =>
            getProduct(l.id).then(
              (p) => [l.id, p],
              (e) => [l.id, e.status === 404 ? null : undefined]
            )
          )
        );
        cart.refresh(new Map(latest));
      }
      setSaving(false);
    }
    for (const key of ['products', 'product', 'movements', 'dashboard', 'bills']) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  return (
    <aside id="cart" aria-label="Cart" className="card mb-16 space-y-3 lg:sticky lg:top-20 lg:mb-0">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Cart</h2>
        {cart.lines.length > 0 && (
          <button type="button" className="cursor-pointer text-sm text-red-700 underline" onClick={cart.clear} disabled={saving}>
            Clear
          </button>
        )}
      </div>
      <FormError error={error} />

      {cart.lines.length === 0 ? (
        <p className="py-6 text-center text-slate-500">Tap a product to add it.</p>
      ) : (
        <form onSubmit={completeSale} className="space-y-3" noValidate>
          <ul className="divide-y divide-slate-100">
            {cart.lines.map((l) => (
              <li key={l.id} className="py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{l.name}</span>
                  <span className="font-semibold">{formatMoney(l.pricePaise * l.quantity)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    className="btn-plain px-3 py-1"
                    aria-label={`One less ${l.name}`}
                    disabled={saving || l.quantity <= 1}
                    onClick={() => cart.setQuantity(l.id, l.quantity - 1)}
                  >
                    −
                  </button>
                  <input
                    className="input w-16 py-1 text-center"
                    inputMode="numeric"
                    aria-label={`Quantity of ${l.name}`}
                    disabled={saving}
                    value={l.quantity}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => cart.setQuantity(l.id, Number(e.target.value.replace(/\D/g, '')))}
                  />
                  <button
                    type="button"
                    className="btn-plain px-3 py-1"
                    aria-label={`One more ${l.name}`}
                    disabled={saving || l.quantity >= l.stock}
                    onClick={() => cart.setQuantity(l.id, l.quantity + 1)}
                  >
                    +
                  </button>
                  <span className="text-xs text-slate-500">× {formatMoney(l.pricePaise)}</span>
                  <button
                    type="button"
                    className="ml-auto cursor-pointer text-sm text-slate-500 underline"
                    aria-label={`Remove ${l.name}`}
                    disabled={saving}
                    onClick={() => cart.remove(l.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
            <span className="font-medium">Total</span>
            <span className="text-3xl font-bold">{formatMoney(total)}</span>
          </div>

          <Field label="Customer name (optional)">
            <input className="input" maxLength={60} value={customer} onChange={(e) => setCustomer(e.target.value)} />
          </Field>
          <Field label="Cash received (₹)">
            <input className="input text-lg" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-plain px-3 py-1 text-sm" onClick={() => setCash((total / 100).toFixed(2))}>
              Exact
            </button>
            {NOTES.filter((n) => n * 100 > total).map((n) => (
              <button key={n} type="button" className="btn-plain px-3 py-1 text-sm" onClick={() => setCash(String(n))}>
                ₹{n}
              </button>
            ))}
          </div>
          <p className="flex justify-between rounded-lg bg-linear-to-r from-emerald-100 to-teal-100 p-3 font-semibold text-emerald-900" aria-live="polite">
            <span>{validCash && change < 0 ? 'Still to collect' : 'Change to return'}</span>
            <span>{validCash ? formatMoney(Math.abs(change)) : '—'}</span>
          </p>
          <button type="submit" className="btn w-full py-3 text-lg" disabled={saving}>
            {saving ? 'Saving…' : 'Take cash and save bill'}
          </button>
        </form>
      )}
    </aside>
  );
}
