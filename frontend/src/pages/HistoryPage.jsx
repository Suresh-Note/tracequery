import { useState, useEffect, useCallback } from "react";
import { Trash2, ArrowLeft, Clock, Search, ChevronLeft, ChevronRight } from "lucide-react";
import DownloadReportButton from "../components/DownloadReportButton";
import { api } from "../api";
import SkeletonLoader from "../components/SkeletonLoader";

import AnswerResult from "../components/AnswerResult";



const PAGE_SIZE = 8;

export default function HistoryPage() {
  const tab = "analytics";
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback((t) => {
    setSelected(null);
    setPage(1);
    setError("");
    setItems([]);
    let active = true;
    api.reports(t).then((d) => { if (active) setItems(d.reports || []); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => load(tab), [tab, load]);

  const open = async (id) => {
    setLoading(true);
    try {
      const data = await api.report(id);
      setSelected(data);
    } catch (e) { setError(e.message); } finally {
      setLoading(false);
    }
  };

  const remove = async (id, e) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((i) => i.id !== id));
    try { await api.deleteReport(id); } catch { load(tab); }
  };

  const filtered = items.filter((item) =>
    !searchQuery || (item.title || "").toLowerCase().includes(searchQuery.toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="workspace-page">
      <header className="workspace-heading"><div><h1>Saved reports</h1><p>Reopen an analyst answer or download its saved HTML report.</p></div></header>


      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
        <div className="search-bar" style={{ minWidth: 200 }}>
          <Search size={14} />
          <input
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            placeholder="Search reports..."
          />
        </div>
      </div>

      {selected ? (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
            <button className="btn-outline" onClick={() => setSelected(null)}>
              <ArrowLeft size={14} /> Back to list
            </button>
            <DownloadReportButton reportId={selected.id} />
          </div>
          <ReportDetail report={selected} />
        </div>
      ) : (
        <div>
          {filtered.length === 0 && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)", fontSize: 14 }}>
              {searchQuery ? "No matching reports found." : `No saved answers yet.`}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {paginated.map((item) => (
              <div
                key={item.id}
                className="report-card"
                style={{ margin: 0, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
                onClick={() => open(item.id)}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: "0 0 3px", fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</p>
                  <p style={{ margin: 0, fontSize: 11.5, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 5 }}>
                    <Clock size={11} /> {item.created_at} {item.table_name && <>· {item.table_name}</>}
                  </p>
                </div>
                <button className="icon-btn" onClick={(e) => remove(item.id, e)} title="Delete"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button key={p} className={p === page ? "active" : ""} onClick={() => setPage(p)}>
                  {p}
                </button>
              ))}
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {error && <p role="alert">{error}</p>}
      {loading && <SkeletonLoader rows={4} />}
    </div>
  );
}

function ReportDetail({ report }) {
  const { type, payload } = report;

  if (type === "analytics") {
    return <article className="report-card"><h2>{report.title}</h2>
      <p>{report.table_name} · {new Date(report.created_at).toLocaleString()}</p>
      <AnswerResult reply={payload} /></article>;
  }

  return null;
}
