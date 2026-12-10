const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const errMsg =
      (data && typeof data === 'object' && (data.details?.join(' ') || data.error)) ||
      `Request failed (${res.status})`;
    const err = new Error(errMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getHealth: (probe = false) => request(`/health${probe ? '?probe=true' : ''}`),
  getReports: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/reports${suffix}`);
  },
  getReport: (id) => request(`/reports/${encodeURIComponent(id)}`),
  createReport: (formData) =>
    request('/reports', {
      method: 'POST',
      body: formData,
    }),
  getMatches: (minScore = 0) => request(`/matches?minScore=${minScore}`),
  getMatch: (id) => request(`/matches/${encodeURIComponent(id)}`),
  verifyMatch: (id, payload) =>
    request(`/matches/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getInvestigations: () => request('/investigations'),
  getAgentsStatus: () => request('/agents/status'),
  getRecoveries: () => request('/recovery'),
  confirmRecovery: (id, party) =>
    request(`/recovery/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ party }),
    }),
  analyzeItem: (formData) =>
    request('/ai/analyze', {
      method: 'POST',
      body: formData,
    }),
  getNotifications: () => request('/notifications'),
  markNotificationRead: (id) =>
    request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  resetDemo: () => request('/demo/reset', { method: 'POST' }),
};
