export const FALLBACK_CATEGORY = 'other';
// The server stores categories in this form, so "Baby Care" and "baby-care" are the same.
export const toCategory = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s-]+/g, '-')
    .replace(/^-|-$/g, '');
export const categoryLabel = (category) => category[0].toUpperCase() + category.slice(1).replaceAll('-', ' ');
export const UNITS = ['pcs', 'kg', 'litre', 'pack', 'box'];

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const formatMoney = (paise) => inr.format(paise / 100);
// The server uses the same rounding, so the cart total always matches the bill.
export const discountedPrice = (paise, percent) => Math.round((paise * (100 - (percent ?? 0))) / 100);
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);

// Expiry dates are stored as UTC midnight, so format them in UTC.
export const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'UTC' }) : 'None');
export const formatLongDate = (iso) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
// Whole days from today to an expiry date, negative once it has passed. Counted in UTC, like the server.
export const daysUntil = (iso) =>
  Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000);
export const formatDateTime = (iso) => new Date(iso).toLocaleString('en-IN').replace(/[ap]m$/, (s) => s.toUpperCase());

export function applyServerErrors(error, setError) {
  for (const { field, message } of error.details ?? []) {
    if (field) setError(field, { message });
  }
  setError('root', { message: error.message });
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
export const formatCompact = (paise) => `₹${compact.format(paise / 100)}`;

// A calendar day such as "2026-12-25", already in the shop's time zone.
export const formatDay = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
