export const CATEGORIES = ['grocery', 'dairy', 'snacks', 'beverages', 'household', 'personal-care', 'other'];
export const UNITS = ['pcs', 'kg', 'litre', 'pack', 'box'];

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const formatMoney = (paise) => inr.format(paise / 100);
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);

// Expiry dates are stored as UTC midnight, so format them in UTC.
export const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'UTC' }) : 'None');
export const formatDateTime = (iso) => new Date(iso).toLocaleString('en-IN');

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
