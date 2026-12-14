import { consumeEvents } from "./utils/streamEvents";
// Vite proxies same-origin requests in development. FastAPI serves them in
// production. Set VITE_API_URL explicitly for a separately hosted backend.
const API = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "tracequery_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function json(res, { notifyUnauthorized = true } = {}) {
  if (res.status === 401 && notifyUnauthorized) {
    // Session expired or was never valid — let the app-level auth state react
    // (log out, show the login screen) without every call site needing to know.
    window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  }
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail || detail; } catch { /* ignore */ }
    const message = Array.isArray(detail) ? detail.map((error) => error.msg).join(" ") : detail;
    const failure = new Error(typeof message === "string" ? message : JSON.stringify(message));
    failure.status = res.status;
    throw failure;
  }
  return res.status === 204 ? null : res.json();
}

export const CONNECTION_MESSAGE = "Can’t reach the sign-in service. If you’re running locally, check that the TraceQuery API and frontend are running, then try again.";

async function authRequest(action, credentials) {
  const signal = AbortSignal.timeout(12000);
  const url = `${API}/api/auth/${action}`;
  let response;
  try {
    response = credentials
      ? await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
        signal,
      })
      : await authFetch(url, { signal });
  } catch {
    throw new Error(CONNECTION_MESSAGE);
  }
  if (response.status >= 500) throw new Error(CONNECTION_MESSAGE);
  return json(response, { notifyUnauthorized: !credentials });
}

// Every authenticated request goes through this instead of raw fetch, so the
// token is attached consistently without repeating it at every call site.
function authFetch(url, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(url, { ...options, headers });
}

async function download(url, filename) {
  const response = await authFetch(url);
  if (!response.ok) return json(response);
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export const api = {
  auth: {
    register: (email, password) =>
      authRequest("register", { email, password }),
    logout: () => authFetch(`${API}/api/auth/logout`, {method: "POST"}),
    login: (email, password) =>
      authRequest("login", { email, password }),
    me: () => authRequest("me"),
  },

  quality: () => authFetch(API + "/api/quality").then(json),
  analystModels: () => authFetch(API + "/api/datasets/analyst/models").then(json),
  askDataset: (name, question, allowHosted, model) => authFetch(`${API}/api/datasets/${encodeURIComponent(name)}/ask`, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({question, allow_hosted: allowHosted, model}),
  }).then(json),
  documentDataset: (name, kind, term, description) => authFetch(`${API}/api/datasets/${encodeURIComponent(name)}/documentation`, {
    method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify({kind, term, description}),
  }).then(json),
  queryDataset: (name, sql) => authFetch(`${API}/api/datasets/${encodeURIComponent(name)}/query`, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({ sql }),
  }).then(json),
  overview: () => authFetch(`${API}/api/overview`).then(json),
  datasets: () => authFetch(`${API}/api/datasets`).then(json),

  upload: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`${API}/api/upload`, { method: "POST", body: fd }).then(json);
  },
  checkData: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`${API}/api/check-data`, { method: "POST", body: fd }).then(json);
  },
  clean: (file, removeDuplicates = false, replacements = {}, allowActiveBlank = false) => {
    const fd = new FormData();
    fd.append("file", file);
    if (allowActiveBlank) fd.append("allow_active_blank", "true");
    fd.append("replacements", JSON.stringify(replacements));
    return authFetch(`${API}/api/clean?remove_duplicates=${removeDuplicates}`, { method: "POST", body: fd }).then(json);
  },
  ingestCleaned: (filename, table_name) =>
    authFetch(`${API}/api/ingest-cleaned`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, table_name }),
    }).then(json),

  chartReport: (question, tableName) =>
    authFetch(`${API}/api/chart-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, table_name: tableName || null }),
    }).then(json),

  /**
   * Streams a chart report's pipeline progress via SSE. Calls onEvent for each
   * parsed event ({type:'progress', step, detail, duration_ms} | {type:'done', result} |
   * {type:'error', content}). Returns a promise that resolves when the stream ends.
   */
  async chartReportStream(question, tableName, onEvent) {
    const res = await authFetch(`${API}/api/chart-report/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, table_name: tableName || null }),
    });
    if (res.status === 401) window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    if (!res.ok || !res.body) throw new Error(`Chart report request failed (${res.status})`);

    return consumeEvents(res, onEvent);
  },

  downloadCleaned: (filename) => download(`${API}/api/download/${encodeURIComponent(filename)}`, filename),
  reviewDataset: (name, offset) => authFetch(`${API}/api/datasets/${encodeURIComponent(name)}/preview?offset=${offset}`).then(json),
  reviewCleaned: (filename, offset) => authFetch(`${API}/api/cleaned-preview/${encodeURIComponent(filename)}?offset=${offset}`).then(json),

  deleteDataset: (table_name) => authFetch(`${API}/api/datasets/${encodeURIComponent(table_name)}`, { method: "DELETE" }).then(json),

  overallAnalysis: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`${API}/api/overall-analysis`, { method: "POST", body: fd }).then(json);
  },
  overallAnalysisTable: (table_name) =>
    authFetch(`${API}/api/overall-analysis-table`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table_name }),
    }).then(json),

  ragStats: () => authFetch(`${API}/api/rag/stats`).then(json),
  ragGlossary: () => authFetch(`${API}/api/rag/glossary`).then(json),
  ragPreview: (question) =>
    authFetch(`${API}/api/rag/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }).then(json),
  joinSuggestions: () => authFetch(`${API}/api/join-suggestions`).then(json),

  clearSession: (sessionId) =>
    authFetch(`${API}/api/session/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
    }).then(json),
  suggestedQuestions: () => authFetch(`${API}/api/suggested-questions`).then(json),
  datasetQuestions: (name) => authFetch(`${API}/api/generate_questions`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ table_name: name }),
  }).then(json),
  learningMetrics: () => authFetch(`${API}/api/metrics`).then(json),
  recentQueries: () => authFetch(`${API}/api/metrics/recent`).then(json),
  columnSemantics: () => authFetch(`${API}/api/rag/column-semantics`).then(json),

  downloadReport: (id) => download(`${API}/api/reports/${id}/download`, `report_${id}.html`),

  reports: (type) => authFetch(`${API}/api/reports${type ? `?type=${type}` : ""}`).then(json),
  report: (id) => authFetch(`${API}/api/reports/${id}`).then(json),
  deleteReport: (id) => authFetch(`${API}/api/reports/${id}`, { method: "DELETE" }).then(json),

  /**
   * Streams a chat response via SSE. Calls onEvent for each parsed event
   * ({type, content, tool_name, tool_args} | {type:'done', charts, final_answer}).
   * Returns a promise that resolves when the stream ends.
   */
  async chatStream(query, model, sessionId, onEvent, tableName, agentMode, llmProvider) {
    const res = await authFetch(`${API}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query, model, session_id: sessionId, table_name: tableName || null,
        agent_mode: agentMode || "single", llm_provider: llmProvider || "groq",
      }),
    });
    if (res.status === 401) window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    if (!res.ok || !res.body) throw new Error(`Chat request failed (${res.status})`);

    return consumeEvents(res, onEvent);
  },
};
