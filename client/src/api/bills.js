import { api } from './client.js';

export const createBill = (body) => api('/bills', { method: 'POST', body }).then((r) => r.data);
export const listBills = (page) => api(`/bills?page=${page}&limit=20`);
export const getBill = (id) => api(`/bills/${id}`).then((r) => r.data);
