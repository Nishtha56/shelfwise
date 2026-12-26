import { useQueryClient } from '@tanstack/react-query';
import { Banknote, FilePenLine, ShoppingCart, Smartphone } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { createBill } from '../../api/bills.js';
import { saveDraft } from '../../api/drafts.js';
import { getProduct } from '../../api/products.js';
import { Field, FormError } from '../../components/ui.jsx';
import { formatMoney, toPaise } from '../../utils/format.js';
import { useCart } from './cart.js';

const NOTES = [100, 200, 500, 2000];
const METHODS = [
  ['cash', 'Cash', Banknote],
  ['upi', 'UPI', Smartphone],
];

export default function Checkout() {
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState('cash');
  const [cash, setCash] = useState('');
  const { customer, draftId } = cart;
  // What changed since the draft was saved, for as long as that draft is open.
  const { draftNotes = [] } = useLocation().state ?? {};
  const [drafted, setDrafted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  // The same cart keeps the same id, so retrying after a lost reply cannot bill twice.
  const attempt = useRef({});

  const isUpi = method === 'upi';
  const total = cart.totalPaise;
  const validCash = /^\d{1,8}(\.\d{1,2})?$/.test(cash);
  const paid = validCash ? toPaise(cash) : 0;
  const change = paid - total;

  const cartBody = () => ({
    ...(draftId && { draftId }),
    ...Object.fromEntries(Object.entries(customer).filter(([, value]) => value.trim())),
    items: cart.lines.map((l) => ({ productId: l.id, quantity: l.quantity })),
  });
  // Ready for the next customer.
  const reset = () => {
    cart.clear();
    setCash('');
    setMethod('cash');
    setError(null);
    setDrafted(false);
  };

  const keepDraft = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveDraft(cartBody());
      reset();
      setDrafted(true);
    } catch (err) {
      setError(err);
    }
    setSaving(false);
    queryClient.invalidateQueries({ queryKey: ['drafts'] });
  };

  const completeSale = async (event) => {
    event.preventDefault();
    if (!isUpi && (!validCash || change < 0)) {
      setError({ message: 'Enter cash of at least the total' });
      return;
    }
    const body = cartBody();
    const signature = JSON.stringify(body.items);
    if (attempt.current.signature !== signature) attempt.current = { signature, requestId: crypto.randomUUID() };

    setSaving(true);
    setError(null);
    try {
      const bill = await createBill({
        requestId: attempt.current.requestId,
        ...body,
        paymentMethod: method,
        ...(isUpi ? {} : { cashPaise: paid }),
        expectedTotalPaise: total,
      });
      cart.clear();
      navigate(`/bills/${bill._id}`, { state: { justSaved: true } });
    } catch (err) {
      setError(err);
      // Stock or a price may have changed since the product was added.
      if (err.status === 409 || err.status === 404) {
        const latest = await Promise.all(
          cart.lines.map((l) =>
            getProduct(l.id).then(
              (p) => [l.id, p],
              (e) => [l.id, e.status === 404 ? null : undefined],
            ),
          ),
        );
        cart.refresh(new Map(latest));
      }
      setSaving(false);
    }
    for (const key of ['products', 'product', 'movements', 'dashboard', 'bills', 'drafts']) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  return (
    <aside
      id="cart"
      aria-label="Cart"
      className="card mb-16 scroll-mt-20 space-y-3 overflow-hidden py-0 shadow-lg lg:sticky lg:top-6 lg:z-10 lg:mb-0 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
    >
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-linear-to-r from-emerald-900 to-teal-700 px-4 py-3 text-white">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ShoppingCart aria-hidden="true" className="size-5" />
          Cart
          {draftId && <span className="badge bg-amber-200 text-amber-950">Draft</span>}
        </h2>
        {cart.lines.length > 0 && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-sm font-medium transition hover:bg-white/25"
              onClick={keepDraft}
              disabled={saving}
            >
              <FilePenLine aria-hidden="true" className="size-4" />
              Save draft
            </button>
            <button type="button" className="cursor-pointer text-sm underline" onClick={reset} disabled={saving}>
              Clear
            </button>
          </div>
        )}
      </div>
      <FormError error={error} />
      {draftId && draftNotes.length > 0 && (
        <ul role="status" className="space-y-1 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
          {draftNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {cart.lines.length === 0 ? (
        <div className="py-10 text-center text-slate-600">
          {drafted && (
            <p role="status" className="mb-6 rounded-lg bg-emerald-100 p-3 text-sm font-medium text-emerald-900">
              Draft saved.{' '}
              <Link className="underline" to="/bills">
                See draft bills
              </Link>
            </p>
          )}
          <ShoppingCart aria-hidden="true" className="mx-auto mb-3 size-12 text-emerald-200" />
          <p className="font-medium">Your cart is empty</p>
          <p className="text-sm">Tap a product to add it.</p>
        </div>
      ) : (
        <form onSubmit={completeSale} className="space-y-3" noValidate>
          <ul className="divide-y divide-slate-100">
            {cart.lines.map((l) => (
              <li key={l.id} className="py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">
                    {l.name}
                    {l.discountPercent > 0 && (
                      <span className="badge ml-2 bg-rose-100 text-rose-800">{l.discountPercent}% off</span>
                    )}
                  </span>
                  <span className="font-semibold">{formatMoney(l.pricePaise * l.quantity)}</span>
                </div>
                <p className="text-sm text-slate-600">
                  {l.discountPercent > 0 && <s className="mr-1.5 text-slate-500">{formatMoney(l.listPaise)}</s>}
                  <span className={l.discountPercent > 0 ? 'font-semibold text-emerald-800' : ''}>
                    {formatMoney(l.pricePaise)}
                  </span>{' '}
                  each
                </p>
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

          {cart.savedPaise > 0 && (
            <dl className="space-y-1 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between">
                <dt>Price before discount</dt>
                <dd>{formatMoney(total + cart.savedPaise)}</dd>
              </div>
              <div className="flex justify-between font-medium text-rose-800">
                <dt>Discount</dt>
                <dd>−{formatMoney(cart.savedPaise)}</dd>
              </div>
            </dl>
          )}
          <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
            <span className="font-medium">Total</span>
            <span className="text-3xl font-bold">{formatMoney(total)}</span>
          </div>

          <div role="group" aria-label="Payment method" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
            {METHODS.map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={method === value}
                disabled={saving}
                onClick={() => {
                  setMethod(value);
                  setError(null);
                }}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg py-2 font-semibold text-slate-700 aria-pressed:bg-white aria-pressed:text-emerald-900 aria-pressed:shadow-sm"
              >
                <Icon aria-hidden="true" className="size-5" />
                {label}
              </button>
            ))}
          </div>
          {isUpi ? (
            <p className="rounded-lg bg-linear-to-r from-emerald-100 to-teal-100 p-3 text-sm text-emerald-900">
              Check that {formatMoney(total)} has arrived in your UPI app, then save the bill.
            </p>
          ) : (
            <>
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
              <p
                className="flex justify-between rounded-lg bg-linear-to-r from-emerald-100 to-teal-100 p-3 font-semibold text-emerald-900"
                aria-live="polite"
              >
                <span>{validCash && change < 0 ? 'Still to collect' : 'Change to return'}</span>
                <span>{validCash ? formatMoney(Math.abs(change)) : '—'}</span>
              </p>
            </>
          )}
          <fieldset className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
            <legend className="sr-only">Customer</legend>
            {[
              ['customerName', 'Customer name', { maxLength: 60 }],
              ['customerPhone', 'Customer phone', { type: 'tel', maxLength: 20 }],
              ['customerEmail', 'Customer email', { type: 'email', maxLength: 254 }],
            ].map(([key, label, props]) => (
              <div key={key} className="col-span-2">
                <Field label={label} error={error?.details?.find((d) => d.field === key)}>
                  <input
                    className="input"
                    autoComplete="off"
                    {...props}
                    value={customer[key]}
                    onChange={(e) => cart.setCustomer(key, e.target.value)}
                  />
                </Field>
              </div>
            ))}
          </fieldset>
          <div className="sticky bottom-0 -mx-4 border-t border-slate-200 bg-white p-4">
            <button type="submit" className="btn w-full py-3 text-lg" disabled={saving}>
              {isUpi ? <Smartphone aria-hidden="true" className="size-5" /> : <Banknote aria-hidden="true" className="size-5" />}
              {saving ? 'Saving…' : isUpi ? 'UPI received, save bill' : 'Take cash and save bill'}
            </button>
          </div>
        </form>
      )}
    </aside>
  );
}
