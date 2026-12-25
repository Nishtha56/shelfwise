import { api } from './client.js';

export const updateProfile = (body) => api('/profile', { method: 'PATCH', body }).then((r) => r.data);
export const setPicture = (picture) => api('/profile/picture', { method: 'PUT', body: { picture } }).then((r) => r.data);
export const removePicture = () => api('/profile/picture', { method: 'DELETE' }).then((r) => r.data);
export const changePassword = (body) => api('/profile/password', { method: 'POST', body });
