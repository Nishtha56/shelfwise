import { api } from './client.js';

export const listProducts = (query) => api(`/products?${new URLSearchParams(query)}`);
export const getProduct = (id) => api(`/products/${id}`).then((r) => r.data);
export const createProduct = (body) => api('/products', { method: 'POST', body }).then((r) => r.data);
export const createProducts = (products) => api('/products/bulk', { method: 'POST', body: { products } }).then((r) => r.data);
export const updateProduct = (id, body) => api(`/products/${id}`, { method: 'PATCH', body }).then((r) => r.data);
export const archiveProduct = (id) => api(`/products/${id}`, { method: 'DELETE' });
export const listMovements = (id, page) => api(`/products/${id}/movements?page=${page}&limit=10`);
export const recordMovement = (body) => api('/movements', { method: 'POST', body }).then((r) => r.data);
export const getSummary = () => {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return api(`/dashboard/summary?since=${midnight.toISOString()}`).then((r) => r.data);
};
export const getSales = (days) => {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return api(`/dashboard/sales?${new URLSearchParams({ days, timezone: timeZone })}`).then((r) => r.data);
};
