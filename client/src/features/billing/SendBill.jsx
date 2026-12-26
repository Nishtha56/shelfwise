import { Mail, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { emailBill } from '../../api/bills.js';
import { Field } from '../../components/ui.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { savedOn, thanks } from './cart.js';

// Asterisks make text bold in WhatsApp.
const off = (i) => (i.discountPercent ? ` (${i.discountPercent}% off)` : '');

const billText = (b, { shopName, gstNumber }, bold = '') =>
  [
    `${bold}${shopName}${bold}`,
    ...(gstNumber ? [`GSTIN: ${gstNumber}`] : []),
    `Bill #${b.number}, ${formatDateTime(b.createdAt)}`,
    '',
    ...b.items.map((i) => `${i.name}: ${i.quantity} x ${formatMoney(i.pricePaise)}${off(i)} = ${formatMoney(i.totalPaise)}`),
    '',
    `${bold}Total: ${formatMoney(b.totalPaise)}${bold}`,
    ...(savedOn(b.items) > 0 ? [`You saved ${formatMoney(savedOn(b.items))}`] : []),
    thanks(b),
  ].join('\n');

// WhatsApp needs the country code. A plain 10-digit number is taken as Indian.
function whatsappNumber(input) {
  const digits = input.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10 && !input.trim().startsWith('+')) return `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

export default function SendBill({ bill, shop }) {
  const [phone, setPhone] = useState(bill.customerPhone ?? '');
  const [phoneError, setPhoneError] = useState(null);
  const [email, setEmail] = useState(bill.customerEmail ?? '');
  const [status, setStatus] = useState({});

  const sendWhatsapp = (event) => {
    event.preventDefault();
    const number = phone.trim() ? whatsappNumber(phone) : '';
    if (number === null) {
      setPhoneError({ message: 'Enter 10 digits, or a number with its country code' });
      return;
    }
    setPhoneError(null);
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(billText(bill, shop, '*'))}`, '_blank', 'noopener');
  };

  const sendEmail = async (event) => {
    event.preventDefault();
    setStatus({ sending: true });
    try {
      await emailBill(bill._id, email.trim());
      setStatus({ sentTo: email.trim() });
    } catch (error) {
      setStatus({ error: error.details?.[0] ?? error, notSetUp: error.code === 'EMAIL_NOT_CONFIGURED' });
    }
  };
  const mailto = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(
    `Bill #${bill.number} from ${shop.shopName}`,
  )}&body=${encodeURIComponent(billText(bill, shop).replaceAll('\n', '\r\n'))}`;

  return (
    <section aria-label="Send bill" className="card space-y-4 print:hidden">
      <h2 className="font-semibold">Send this bill</h2>
      <form onSubmit={sendWhatsapp} className="space-y-2" noValidate>
        <Field label="WhatsApp number" error={phoneError}>
          <input
            className="input"
            type="tel"
            placeholder="98765 43210"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <button type="submit" className="btn w-full">
          <MessageCircle aria-hidden="true" className="size-5" />
          Send on WhatsApp
        </button>
        <p className="text-xs text-slate-600">Leave the number empty to choose a contact in WhatsApp.</p>
      </form>
      <form onSubmit={sendEmail} className="space-y-2 border-t border-slate-200 pt-4" noValidate>
        <Field label="Email address" error={status.error}>
          <input
            className="input"
            type="email"
            placeholder="customer@example.com"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <button type="submit" className="btn w-full" disabled={status.sending || !email.trim()}>
          <Mail aria-hidden="true" className="size-5" />
          {status.sending ? 'Sending…' : 'Send by email'}
        </button>
        {status.notSetUp && (
          <a className="btn-plain w-full" href={mailto}>
            Open in my mail app instead
          </a>
        )}
        <p role="status" className="text-sm font-medium text-emerald-800">
          {status.sentTo && (
            <>
              Bill sent to <span className="normal-case">{status.sentTo}</span>
            </>
          )}
        </p>
      </form>
    </section>
  );
}
