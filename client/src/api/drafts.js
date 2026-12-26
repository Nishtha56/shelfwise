import { api } from './client.js';

export const listDrafts = () => api('/drafts').then((r) => r.data);
export const saveDraft = (body) => api('/drafts', { method: 'POST', body }).then((r) => r.data);
export const deleteDraft = (id) => api(`/drafts/${id}`, { method: 'DELETE' });
