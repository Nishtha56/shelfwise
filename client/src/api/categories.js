import { api } from './client.js';

export const listCategories = () => api('/categories').then((r) => r.data);
export const addCategory = (name) => api('/categories', { method: 'POST', body: { name } }).then((r) => r.data);
export const deleteCategory = (name) => api(`/categories/${encodeURIComponent(name)}`, { method: 'DELETE' }).then((r) => r.data);
