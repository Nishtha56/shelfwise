import { api } from './client.js';

export const getMe = () =>
  api('/auth/me')
    .then((r) => r.data)
    .catch((error) => {
      if (error.status === 401) return null;
      throw error;
    });
export const login = (body) => api('/auth/login', { method: 'POST', body }).then((r) => r.data);
export const register = (body) => api('/auth/register', { method: 'POST', body }).then((r) => r.data);
export const logout = () => api('/auth/logout', { method: 'POST' });
