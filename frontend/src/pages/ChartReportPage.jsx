import { useState, useEffect } from "react";
import { Send, AlertTriangle, Activity, Sparkles, ChevronDown, ChevronLeft, Search, Clock, Plus, Copy, Check, Zap, GitBranch, BarChart3, ArrowRight, FileText, Wrench, CornerDownRight, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ChartBlock from "../components/ChartBlock";
import DownloadReportButton from "../components/DownloadReportButton";
import ReportVerification from "../components/ReportVerification";
import SQLHighlight from "../components/SQLHighlight";
import ReportSkeleton from "../components/ReportSkeleton";
import { api } from "../api";

function suggestedQuestions(table) {
  const column = table?.column_names?.[0];
  return [
    { text: "How many rows are in this dataset?", icon: BarChart3 },
    { text: "Show a sample of the first 10 records.", icon: FileText },
    { text: column ? `Which values of "${column}" occur most often?` : "Which columns contain missing values?", icon: Activity },
  ];
}

export default function ChartReportPage({ tables = [], initialTable = "" }) {
  const [question, setQuestion] = useState("");
  const [table, setTable] = useState(Array.isArray(initialTable) ? ":selected" : initialTable);
  const [selected, setSelected] = useState(Array.isArray(initialTable) ? initialTable : []);
  const [starterQuestions, setStarterQuestions] = useState(null);
  const singleDataset = table === ":selected" ? (selected.length === 1 ? selected[0] : "") : table;
  useEffect(() => {
    if (!singleDataset) return;
    let active = true;
    api.datasetQuestions(singleDataset).then(data => {
      if (active) setStarterQuestions({ name: singleDataset, questions: data.questions });
    }).catch(() => { if (active) setStarterQuestions(null); });
    return () => { active = false; };
  }, [singleDataset]);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [queryTime, setQueryTime] = useState(null);
  const [progressSteps, setProgressSteps] = useState([]);
  const [traceOpen, setTraceOpen] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    api.reports("chart").then((d) => setHistory(d.reports || [])).catch(() => {});
  }, []);

  const run = async (q) => {
    const query = (q ?? question).trim();
    if (!query || loading) return;
    if (table === ":selected" && !selected.length) {
      setError("Select at least one dataset for this question.");
      return;
    }
    setLoading(true);
    setError("");
    setReport(null);
    setQueryTime(null);
    setProgressSteps([]);
    try {
      const t0 = performance.now();
      let finalResult = null;
      await api.chartReportStream(query, table === ":selected" ? selected : table || undefined, (evt) => {
        if (evt.type === "progress") {
          setProgressSteps((prev) => [...prev, evt]);
        } else if (evt.type === "done") {
          finalResult = evt.result;
        } else if (evt.type === "error") {
          setError(evt.content || "Failed to generate report.");
        }
      });
      setQueryTime(((performance.now() - t0) / 1000).toFixed(2));
      if (finalResult) {
        if (finalResult.error) setError(finalResult.error);
        setReport(finalResult);
        api.reports("chart").then((d) => setHistory(d.reports || [])).catch(() => {});
      }
    } catch (e) {
      setError(e.message || "Failed to generate report.");
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async (id) => {
    setLoading(true);
    try {
      const data = await api.report(id);
      if (data.payload) {
        setReport(data.payload);
        setQuestion(data.payload.question || "");
        setError("");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const copySQL = () => {
    if (!report?.sql) return;
    navigator.clipboard.writeText(report.sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const filteredHistory = history.filter((h) =>
    !searchQuery || (h.title || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const newQuestion = () => {
    setQuestion("");
    setReport(null);
    setError("");
    setProgressSteps([]);
    setTraceOpen(false);
  };

  return (
    <div style={{ display: "flex", height: "100%", position: "relative" }} role="main" aria-label="Chart Report">
      {/* History sidebar */}
      {historyOpen && (
        <div className="chart-history-sidebar" role="complementary" aria-label="Query history">
          <div className="chart-history-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Clock size={15} color="var(--text-muted)" />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>History</h3>
            </div>
            <button className="icon-btn" aria-label="Close question history" onClick={() => setHistoryOpen(false)} style={{ width: 28, height: 28 }}>
              <ChevronLeft size={14} />
            </button>
          </div>
          <button className="chart-new-question-btn" onClick={newQuestion}>
            <Plus size={14} /> New question
          </button>
          <div className="chart-history-search">
            <Search size={13} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions..."
            />
          </div>
          <div className="chart-history-list">
            {filteredHistory.map((item) => (
              <button
                key={item.id}
                className={`chart-history-item${report?.id === item.id ? " active" : ""}`}
                onClick={() => loadHistory(item.id)}
              >
                <p className="chart-history-title">{item.title}</p>
                <p className="chart-history-time"><Clock size={10} /> {item.created_at}</p>
              </button>
            ))}
            {filteredHistory.length === 0 && (
              <div className="chart-history-empty">
                <FileText size={40} color="var(--border)" strokeWidth={1.2} />
                <p>No questions yet.</p>
                <p style={{ fontSize: 11.5 }}>Ask your first question to get started!</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Top bar */}
        <div className="chart-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {!historyOpen && (
              <button className="icon-btn" aria-label="Open question history" onClick={() => setHistoryOpen(true)} style={{ width: 28, height: 28 }}>
                <ChevronLeft size={14} style={{ transform: "rotate(180deg)" }} />
              </button>
            )}
            <h2 className="crp-page-title">Ask a Question</h2>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="selector">
              <select aria-label="Dataset to analyze" value={table} onChange={(e) => setTable(e.target.value)} style={{ minWidth: 160 }}>
                <option value="">All datasets</option>
                <option value=":selected">Choose related datasets</option>
                {tables.map((t) => <option key={t.table_name} value={t.table_name}>{t.table_name}</option>)}
              </select>
              <ChevronDown size={13} className="chev" />
            </div>
          </div>
        </div>

        {table === ":selected" && <fieldset className="related-datasets" disabled={loading}>
          <legend>Datasets for this question</legend>
          {tables.map(({ table_name: name }) => <label key={name}><input type="checkbox" checked={selected.includes(name)}
            onChange={e => setSelected(prev => e.target.checked ? [...prev, name] : prev.filter(n => n !== name))} /> {name}</label>)}
        </fieldset>}
        {/* Messages / results area */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
          <div style={{ maxWidth: 900, margin: "0 auto" }}>
            {/* Landing state */}
            {!report && !loading && !error && (
              <div className="chart-landing">
                <h1 className="chart-landing-title">Ask a question</h1>
                <p className="chart-landing-subtitle">
                  Ask a question about your data — I'll write SQL, run it, and show results with charts.
                </p>
                <div className="chart-suggestion-grid" role="group" aria-label="Suggested questions">
                  {(table === ":selected" && selected.length > 1
                    ? [{text: `How many records are in each of ${selected.join(", ")}?`, icon: BarChart3},
                       {text: "Which records in the related datasets have no matching record?", icon: GitBranch}]
                    : starterQuestions?.name === singleDataset && starterQuestions.questions?.length
                      ? starterQuestions.questions.map(text => ({text, icon: BarChart3}))
                      : suggestedQuestions(tables.find(t => t.table_name === singleDataset))).map((s) => (
                    <button
                      key={s.text}
                      className="chart-suggestion-card"
                      onClick={() => { setQuestion(s.text); run(s.text); }}
                    >
                      <div className="chart-suggestion-icon" style={{ background: "var(--primary-light)" }}>
                        <s.icon size={20} color="var(--primary)" />
                      </div>
                      <span className="chart-suggestion-text">{s.text}</span>
                      <ArrowRight size={16} className="chart-suggestion-arrow" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* User question card */}
            {(report || loading) && (
              <div className="crp-question-card">
                <div className="crp-question-avatar">
                  <User size={18} color="#fff" />
                </div>
                <p className="crp-question-text">{report?.question || question}</p>
                {!loading && (
                  <div className="crp-question-check">
                    <Send size={16} color="#fff" />
                  </div>
                )}
              </div>
            )}

            {loading && progressSteps.length === 0 && <ReportSkeleton />}

            {loading && progressSteps.length > 0 && (
              <div className="crp-section" aria-live="polite" aria-label="Pipeline progress">
                <div className="crp-section-header">
                  <span className="crp-section-title">Working on it…</span>
                </div>
                <div className="crp-progress-list">
                  {progressSteps.map((s, i) => (
                    <div key={i} className="crp-progress-item">
                      <Check size={13} className="crp-progress-check" />
                      <span className="crp-progress-label">{s.step}</span>
                      {s.detail ? <span className="crp-progress-detail">{s.detail}</span> : null}
                      <span className="crp-progress-time">{(s.duration_ms / 1000).toFixed(2)}s</span>
                    </div>
                  ))}
                  <div className="crp-progress-item crp-progress-pending">
                    <span className="crp-progress-spinner" />
                    <span className="crp-progress-label">Working…</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="error-msg" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 16 }}>
                <AlertTriangle size={14} style={{ marginTop: 2, flexShrink: 0 }} /> {error}
              </div>
            )}

            {report && !error && (
              <div className="crp-results">
                {/* Auto-correct banner */}
                {report.self_verify?.verdict === "FIX" && (
                  <div className="auto-correct-banner">
                    <Wrench size={15} />
                    <div>
                      <strong>Auto-corrected before running</strong> — {report.self_verify.reason || "The AI reviewed the generated SQL and applied a correction before execution."}
                    </div>
                  </div>
                )}

                <ReportVerification report={report} />

                {/* Generated SQL */}
                {report.sql && report.sql !== "(multi-step)" && (
                  <div className="crp-section">
                    <div className="crp-section-header">
                      <h3 className="crp-section-title">Generated SQL</h3>
                      <button onClick={copySQL} className="crp-copy-btn">
                        {copied ? <>Copied <Check size={13} /></> : <>Copy SQL <Copy size={13} /></>}
                      </button>
                    </div>
                    <div className="code-block crp-sql-block">
                      <SQLHighlight sql={report.sql} />
                      <span className="crp-query-ready"><Check size={13} /> Query ready</span>
                    </div>
                  </div>
                )}

                {/* Query Result: table + chart side by side */}
                {report.rows?.length > 0 && (
                  <div className="crp-section">
                    <div className="crp-section-header">
                      <h3 className="crp-section-title">Query Result</h3>
                      <span className="crp-row-count">
                        {report.row_count} rows returned{queryTime ? ` • ${queryTime}s` : ""}
                      </span>
                    </div>
                    <div className="result-split">
                      <div className="result-split-table">
                        <div className="data-table-wrap">
                          <table className="data-table" role="table" aria-label="Query results">
                            <thead>
                              <tr>
                                <th style={{ width: 55 }}>Row</th>
                                {report.columns.map((c) => <th key={c}>{c}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {report.rows.slice(0, 20).map((r, i) => (
                                <tr key={i}>
                                  <td style={{ color: "var(--text-muted)", fontWeight: 600, textAlign: "center" }}>{i + 1}</td>
                                  {report.columns.map((c) => <td key={c}>{String(r[c] ?? "")}</td>)}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      {report.charts?.length > 0 && (
                        <div className="result-split-chart">
                          <ChartBlock chartJson={report.charts[0]} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Insight card with confidence donut */}
                {(report.plain_answer || report.narrative) && (
                  <div>
                    {report.plain_answer && (
                      <div className="crp-insight-card">
                        <div className="crp-insight-content">
                          <p className="crp-insight-label"><Sparkles size={14} /> INSIGHT</p>
                          <p className="crp-insight-text">{report.plain_answer}</p>
                        </div>
                        {Number.isFinite(report.confidence?.confidence) && !report.verification?.requires_review && (
                          <div className="crp-insight-donut">
                            <ConfidenceDonut value={report.confidence.confidence} />
                          </div>
                        )}
                      </div>
                    )}
                    {report.narrative && (
                      <div className="report-card" style={{ marginTop: 14 }}>
                        <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{report.narrative}</ReactMarkdown></div>
                      </div>
                    )}
                  </div>
                )}

                {/* Remaining charts */}
                {report.charts?.slice(1).map((c, i) => <ChartBlock key={i} chartJson={c} />)}

                {/* Data accuracy warning */}
                {report.hallucination_check?.has_hallucination && (
                  <div className="data-accuracy-warning">
                    <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <strong>Data accuracy warning</strong> — {report.hallucination_check.details}
                    </span>
                  </div>
                )}

                {/* Download Report */}
                {report.id && (
                  <div style={{ marginTop: 12 }}>
                    <DownloadReportButton reportId={report.id} className="btn-outline crp-download-btn" />
                  </div>
                )}

                {/* Pipeline Trace — real observability into what the agent actually did */}
                {report.trace?.length > 0 && (
                  <div className="crp-section" style={{ marginTop: 14 }}>
                    <button
                      className="crp-trace-toggle"
                      onClick={() => setTraceOpen((v) => !v)}
                      aria-expanded={traceOpen}
                    >
                      <Zap size={13} />
                      <span>Pipeline Trace ({report.trace.length} steps, {(report.trace.reduce((a, s) => a + s.duration_ms, 0) / 1000).toFixed(2)}s total)</span>
                      <ChevronDown size={13} style={{ transform: traceOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
                    </button>
                    {traceOpen && (
                      <div className="crp-progress-list" style={{ marginTop: 10 }}>
                        {report.trace.map((s, i) => (
                          <div key={i} className="crp-progress-item">
                            <Check size={13} className="crp-progress-check" />
                            <span className="crp-progress-label">{s.step}</span>
                            {s.detail ? <span className="crp-progress-detail">{s.detail}</span> : null}
                            <span className="crp-progress-time">{(s.duration_ms / 1000).toFixed(2)}s</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Follow-up Questions */}
                {report.followups?.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    <p className="followup-header">Follow-up Questions</p>
                    <div className="followup-grid">
                      {report.followups.map((f, i) => (
                        <button key={i} className="followup-card" onClick={() => { setQuestion(f); run(f); }}>
                          <CornerDownRight size={14} className="followup-arrow" />
                          <span>{f}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom input bar */}
        <div className="chart-input-bar">
          <div className="chart-input-inner">
            <div className="chart-input-icon">
              <Sparkles size={16} color="var(--primary)" />
            </div>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(); } }}
              placeholder="Ask about your data... (Enter to send)"
              disabled={loading}
              aria-label="Ask a question about your data"
            />
            <button className="send-btn" onClick={() => run()} disabled={!question.trim() || loading} style={{ width: 38, height: 38, borderRadius: 10 }} aria-label="Send question">
              <Send size={16} />
            </button>
          </div>
          <p style={{ textAlign: "center", fontSize: 10.5, color: "var(--text-light)", margin: "6px 0 0" }}>
            AI can make mistakes. Verify important results.
          </p>
        </div>
      </div>
    </div>
  );
}

function ConfidenceDonut({ value }) {
  const pct = value * 10;
  const radius = 34;
  const stroke = 6;
  const circumference = 2 * Math.PI * radius;
  const filled = (pct / 100) * circumference;
  const color = pct >= 70 ? "var(--success)" : pct >= 40 ? "var(--warning)" : "var(--danger)";
  return (
    <svg width="84" height="84" viewBox="0 0 84 84">
      <circle cx="42" cy="42" r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} opacity="0.4" />
      <circle
        cx="42" cy="42" r={radius} fill="none"
        stroke={color} strokeWidth={stroke}
        strokeDasharray={`${filled} ${circumference - filled}`}
        strokeDashoffset={circumference / 4}
        strokeLinecap="round"
        style={{ transition: "stroke-dasharray 0.6s ease" }}
      />
      <text x="42" y="40" textAnchor="middle" fontSize="18" fontWeight="800" fill={color} fontFamily="var(--font-display)">{value}/10</text>
      <text x="42" y="54" textAnchor="middle" fontSize="8" fill="var(--text-muted)" fontFamily="var(--font)">model score</text>
    </svg>
  );
}
