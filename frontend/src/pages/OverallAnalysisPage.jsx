import { useState, useRef } from "react";
import { UploadCloud, AlertTriangle, RefreshCw, GitMerge, Database, ChevronDown } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ChartBlock from "../components/ChartBlock";
import DownloadReportButton from "../components/DownloadReportButton";
import { api } from "../api";
import { kpiColor } from "../utils/kpiColor";

export default function OverallAnalysisPage({ tables = [], onIngested }) {
  const [mode, setMode] = useState("upload"); // 'upload' | 'existing'
  const [existingTable, setExistingTable] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [joins, setJoins] = useState([]);
  const fileInputRef = useRef();

  const loadJoins = (tableName) => {
    if (!tableName) return;
    api.joinSuggestions()
      .then((d) => setJoins((d.suggestions || []).filter((j) => j.table_a === tableName || j.table_b === tableName)))
      .catch(() => {});
  };

  const handleFile = async (f) => {
    if (!f) return;
    setBusy(true);
    setError("");
    setResult(null);
    setJoins([]);
    try {
      const data = await api.overallAnalysis(f);
      setResult(data);
      onIngested?.();
      loadJoins(data.table_name);
    } catch (e) {
      setError(e.message || "Failed to analyze file.");
    } finally {
      setBusy(false);
    }
  };

  const runExisting = async () => {
    if (!existingTable || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    setJoins([]);
    try {
      const data = await api.overallAnalysisTable(existingTable);
      setResult(data);
      loadJoins(data.table_name);
    } catch (e) {
      setError(e.message || "Failed to analyze dataset.");
    } finally {
      setBusy(false);
    }
  };

  const scoreColor = (v) => (v >= 80 ? "var(--success)" : v >= 50 ? "var(--warning)" : "var(--danger)");

  return (
    <div className="workspace-page">
      <header className="workspace-heading"><div><h1>Analyze a dataset</h1><p>Review data quality, trends, and findings in one report.</p></div></header>


      {!result && !busy && (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 20 }}>
          <button className={mode === "upload" ? "btn-primary" : "btn-outline"} onClick={() => setMode("upload")}>
            <UploadCloud size={14} /> Upload new file
          </button>
          <button className={mode === "existing" ? "btn-primary" : "btn-outline"} onClick={() => setMode("existing")} disabled={!tables.length}>
            <Database size={14} /> Select existing dataset
          </button>
        </div>
      )}

      {!result && !busy && mode === "upload" && (
        <div
          className={`dropzone ${dragActive ? "drag-active" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Choose a CSV or Excel file"
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click(); } }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files?.[0]); }}
          style={{ padding: "60px 20px" }}
        >
          <div className="up-icon" style={{ width: 56, height: 56 }}><UploadCloud size={26} /></div>
          <div>
            <p style={{ margin: "0 0 6px", fontWeight: 700, fontSize: 16 }}>Drop your dataset here</p>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>CSV or Excel — analyzed and ingested in one step</p>
          </div>
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
        </div>
      )}

      {!result && !busy && mode === "existing" && (
        <div className="report-card">
          <p className="section-label">Dataset</p>
          <div className="selector" style={{ width: "100%", marginBottom: 14 }}>
            <select value={existingTable} onChange={(e) => setExistingTable(e.target.value)} style={{ width: "100%", padding: "10px 30px 10px 14px" }}>
              <option value="">-- Choose a dataset --</option>
              {tables.map((t) => <option key={t.table_name} value={t.table_name}>{t.table_name} ({(t.row_count || 0).toLocaleString()} rows)</option>)}
            </select>
            <ChevronDown size={14} className="chev" />
          </div>
          <button className="btn-primary" style={{ width: "100%", justifyContent: "center", padding: "12px 0" }} onClick={runExisting} disabled={!existingTable}>
            Analyze
          </button>
        </div>
      )}

      {busy && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 0", gap: 16 }}>
          <div className="spinner" style={{ width: 40, height: 40 }} />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Auditing data quality, profiling columns, and writing the report...</p>
        </div>
      )}

      {error && (
        <div className="error-msg" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {result && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <div>
              <h2 style={{ margin: "0 0 4px", fontSize: 19 }}>{result.filename}</h2>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)" }}>
                {result.audit.raw_rows?.toLocaleString()} rows &times; {result.audit.raw_cols} columns
                {result.table_name && result.table_name !== result.filename && <> · ingested as <code>{result.table_name}</code></>}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {result.id && <DownloadReportButton reportId={result.id} />}
              <button className="btn-outline" onClick={() => { setResult(null); setError(""); setExistingTable(""); }}><RefreshCw size={14} /> Analyze another</button>
            </div>
          </div>

          {result.kpis?.length > 0 && (
            <div className="report-card">
              <div className="stat-grid" style={{ gridTemplateColumns: `repeat(${result.kpis.length}, 1fr)`, margin: 0 }}>
                {result.kpis.map((k, i) => (
                  <div className="stat-box" key={i} style={{ textAlign: "center" }}>
                    <div className="v" style={{ color: kpiColor(k.color_class) }}>{k.value}</div>
                    <div className="k">{k.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="report-card">
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <HealthDonut score={result.audit.health_score} color={scoreColor(result.audit.health_score)} />
              <div className="stat-grid" style={{ flex: 1, gridTemplateColumns: "repeat(2, 1fr)", margin: 0 }}>
                <div className="stat-box"><div className="v">{result.audit.duplicate_count}</div><div className="k">Duplicates</div></div>
                <div className="stat-box"><div className="v">{result.audit.total_missing}</div><div className="k">Missing values</div></div>
              </div>
            </div>
          </div>

          {result.narrative && (
            <div className="report-card">
              <p className="section-label">Problems, Solutions &amp; Recommendations</p>
              <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{result.narrative}</ReactMarkdown></div>
            </div>
          )}

          {result.profile_summary?.length > 0 && (
            <div className="report-card">
              <p className="section-label">Column Profile</p>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Column</th><th>Type</th><th>Nulls</th><th>Unique</th><th>Min</th><th>Max</th><th>Mean</th></tr></thead>
                  <tbody>
                    {result.profile_summary.map((r, i) => (
                      <tr key={i}>
                        <td>{r.Column}</td><td>{r.Type}</td><td>{r.Nulls}</td><td>{r.Unique}</td>
                        <td>{r.Min ?? "N/A"}</td><td>{r.Max ?? "N/A"}</td><td>{r.Mean ?? "N/A"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.profile_charts?.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 14 }}>
              {result.profile_charts.map((c, i) => (
                <ChartBlock key={i} chartJson={c.chart ?? c} title={c.title} />
              ))}
            </div>
          )}

          {joins.length > 0 && (
            <div className="report-card">
              <p className="section-label"><GitMerge size={13} /> Suggested joins with existing datasets</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {joins.slice(0, 5).map((j, i) => (
                  <div key={i} style={{ padding: "10px 14px", background: "var(--hover-bg)", borderRadius: "var(--radius-sm)", borderLeft: j.is_key ? "3px solid var(--success)" : "3px solid var(--border)" }}>
                    <p style={{ margin: "0 0 4px", fontSize: 13 }}>
                      {j.table_a} &harr; {j.table_b} on <code>{j.shared_col}</code> {j.is_key && <span style={{ fontSize: 10.5, color: "var(--success)", fontWeight: 700 }}>LIKELY KEY</span>}
                    </p>
                    {j.overlap_count != null && (
                      <p style={{ margin: "0 0 4px", fontSize: 11, color: "var(--text-muted)" }}>
                        {j.overlap_count.toLocaleString()} matching values · {j.match_pct}% overlap
                      </p>
                    )}
                    <code style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{j.sql.replace(/\n/g, " ")}</code>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HealthDonut({ score, color }) {
  const radius = 40;
  const stroke = 8;
  const circumference = 2 * Math.PI * radius;
  const filled = (score / 100) * circumference;
  return (
    <div className="health-donut" style={{ flexShrink: 0 }}>
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx="50" cy="50" r={radius} fill="none"
          stroke={color} strokeWidth={stroke}
          strokeDasharray={`${filled} ${circumference - filled}`}
          strokeDashoffset={circumference / 4}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.6s ease" }}
        />
        <text x="50" y="46" textAnchor="middle" fontSize="20" fontWeight="800" fill={color} fontFamily="var(--font-display)">{score}%</text>
        <text x="50" y="62" textAnchor="middle" fontSize="9" fill="var(--text-muted)">Health</text>
      </svg>
    </div>
  );
}
