// API client for the FinSight backend (defaults to http://localhost:8000 for local dev).
// Production uses the same origin by default (nginx proxies the dashboard API),
// or VITE_API_URL=https://api.example.com for a separate API host.

const BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${body}`);
  }
  return res.json();
}

export const api = {
  health: () => request("/health"),
  kpis: () => request("/api/dashboard/kpis"),
  purposeBreakdown: () => request("/api/dashboard/purpose-breakdown"),
  monthlyTransactions: () => request("/api/dashboard/monthly-transactions"),
  risk: () => request("/api/dashboard/risk"),
  fraud: () => request("/api/dashboard/fraud"),
  collections: () => request("/api/dashboard/collections"),
  exportOptions: (dataset) =>
    request(`/api/dashboard/export/options?dataset=${encodeURIComponent(dataset)}`),
  exportData: ({ dataset, start, end, columns }) => {
    const params = new URLSearchParams({ dataset });
    if (start && end) {
      params.set("start", start);
      params.set("end", end);
    }
    if (columns?.length) {
      params.set("columns", columns.join(","));
    }
    return request(`/api/dashboard/export/data?${params.toString()}`);
  },
  view: (name, limit = 1000) => request(`/api/views/${name}?limit=${limit}`),
  exportUrl: (name) => `${BASE}/api/export/${name}`,

  predictFraud: (payload) =>
    request("/api/predict/fraud", { method: "POST", body: JSON.stringify(payload) }),
  predictProfile: (payload) =>
    request("/api/predict/customer-profile", { method: "POST", body: JSON.stringify(payload) }),
  predictBatch: async (model, file) => {
    const form = new FormData();
    form.append("model", model);
    form.append("file", file);
    const res = await fetch(`${BASE}/api/predict/batch`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json();
  },

  complianceNpl: () => request("/api/compliance/npl"),
  complianceFlagged: (limit = 100) => request(`/api/compliance/npl-flagged?limit=${limit}`),
  ingestCompliance: async (file) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${BASE}/api/compliance/ingest`, { method: "POST", body: form });
    if (!res.ok) {
      let message = `${res.status} ${res.statusText}`;
      try {
        const body = await res.json();
        if (body.detail) message = body.detail;
      } catch { /* ignore */ }
      throw new Error(message);
    }
    return res.json();
  },

  login: (username, password) =>
    request("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }),
};

export default api;
