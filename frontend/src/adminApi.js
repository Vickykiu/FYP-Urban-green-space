export async function adminRequest(url, { signal, csrfToken, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (csrfToken) headers.set('X-CSRFToken', csrfToken);
  const response = await fetch(url, { ...options, headers, signal, cache: 'no-store', credentials: 'same-origin' });
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    const error = new Error(payload?.error || (response.status === 401 ? 'Sign in to the administrator portal.'
      : response.status === 403 ? 'Your account does not have permission to perform this action.'
        : response.status === 409 ? 'The data changed. Refresh the page and try again.'
          : 'The administrator service is unavailable. Check the backend and try again.'));
    error.status = response.status;
    error.fields = payload?.fields;
    throw error;
  }
  if (!payload) throw new Error('The administrator service returned an unexpected response.');
  return payload;
}

export async function loadAdminSession(options = {}) {
  const data = await adminRequest('/api/admin/session/', options);
  if (typeof data.csrf_token !== 'string' || !data.permissions || !data.dataset_permissions) {
    throw new Error('Administrator session information is incomplete.');
  }
  return data;
}

export function validationErrorSummary(error) {
  const fields = error?.fields;
  if (!fields || typeof fields !== 'object') return '';
  return Object.entries(fields).flatMap(([field, messages]) =>
    (Array.isArray(messages) ? messages : [messages]).map(item => `${field}: ${typeof item === 'string' ? item : item?.message || 'Invalid value.'}`)
  ).join(' ');
}
