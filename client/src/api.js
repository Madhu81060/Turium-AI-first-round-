const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload?.error?.message || `Request failed with status ${response.status}.`;
    const err = new Error(message);
    err.status = response.status;
    err.code = payload?.error?.code;
    err.requestId = payload?.error?.requestId;
    throw err;
  }

  return payload;
}

export function fetchHealth() {
  return request('/health');
}

export function fetchItems() {
  return request('/items');
}

export function ingestItem({ type, title, content }) {
  return request('/ingest', {
    method: 'POST',
    body: JSON.stringify({
      type,
      content,
      ...(title ? { title } : {}),
    }),
  });
}

export function deleteItemById(id) {
  return request(`/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function runQuery({ question, topK, history }) {
  return request('/query', {
    method: 'POST',
    body: JSON.stringify({
      question,
      ...(topK ? { topK } : {}),
      ...(history?.length ? { history } : {}),
    }),
  });
}
