import { api } from './client.js';

export const createBill = (body) => api('/bills', { method: 'POST', body }).then((r) => r.data);
export const listBills = (query) => api(`/bills?${new URLSearchParams({ ...query, limit: 20 })}`);
export const getBill = (id) => api(`/bills/${id}`).then((r) => r.data);
export const emailBill = (id, email) => {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return api(`/bills/${id}/email`, { method: 'POST', body: { email, timezone: timeZone } });
};
