let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

export class ApiRequestError extends Error {
  constructor(status, { code, message, details } = {}) {
    super(message ?? 'Could not reach the server');
    this.status = status;
    this.code = code;
    this.details = details ?? [];
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0);
  }
  if (res.status === 204) return null;
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload) {
    if (res.status === 401 && path !== '/auth/login') onUnauthorized();
    throw new ApiRequestError(res.status, payload?.error);
  }
  return payload;
}
