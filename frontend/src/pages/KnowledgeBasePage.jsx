import { useState, useEffect } from "react";
import { Database, Search, GitMerge, Layers, Send, MessageCircle, ChevronRight, Plus, MoreVertical } from "lucide-react";
import { api } from "../api";

const TERMS_PER_PAGE = 7;

export default function KnowledgeBasePage() {
  const [stats, setStats] = useState(null);
  const [glossary, setGlossary] = useState({});
  const [glossarySearch, setGlossarySearch] = useState("");
  const [joins, setJoins] = useState([]);
  const [question, setQuestion] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showAllTerms, setShowAllTerms] = useState(false);

  useEffect(() => {
    api.ragStats().then(setStats).catch(() => {});
    api.ragGlossary().then((d) => setGlossary(d.glossary || {})).catch(() => {});
    api.joinSuggestions().then((d) => setJoins(d.suggestions || [])).catch(() => {});
  }, []);

  const runPreview = async () => {
    if (!question.trim()) return;
    setPreviewLoading(true);
    try {
      const data = await api.ragPreview(question);
      setPreview(data);
    } finally {
      setPreviewLoading(false);
    }
  };

  const glossaryEntries = Object.entries(glossary).filter(([term, def]) =>
    !glossarySearch || term.toLowerCase().includes(glossarySearch.toLowerCase()) || def.toLowerCase().includes(glossarySearch.toLowerCase())
  );
  const displayedTerms = showAllTerms ? glossaryEntries : glossaryEntries.slice(0, TERMS_PER_PAGE);
  const totalTerms = glossaryEntries.length;

  return (
    <div className="kb-page">
      <header className="workspace-heading"><div><h1>Knowledge base</h1><p>Review indexed datasets, business terms, and suggested joins.</p></div></header>
      {/* Stat cards */}
      {stats && (
        <div className="kb-stats-grid">
          <StatCard
            icon={<Database size={20} />}
            label="Datasets Learned"
            value={stats.schema_count}
            subtitle="Datasets analyzed and indexed"
            color="#1a7f4b" bg="rgba(26,127,75,0.08)"
          />
          <StatCard
            icon={<MessageCircle size={20} />}
            label="Questions Remembered"
            value={stats.query_count}
            subtitle="Similar questions for better answers"
            color="#2d8f5e" bg="rgba(45,143,94,0.08)"
          />
          <StatCard
            icon={<Layers size={20} />}
            label="Business Terms"
            value={Object.keys(glossary).length}
            subtitle="Domain terms and definitions"
            color="#3a9d6b" bg="rgba(58,157,107,0.08)"
          />
        </div>
      )}

      {/* Try a Question */}
      <div className="kb-question-card">
        <div className="kb-question-content">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Search size={18} color="var(--primary)" />
            <span style={{ fontSize: 16, fontWeight: 700 }}>Try a Question</span>
          </div>
          <p className="kb-question-desc">
            Type a question below to see exactly what the AI would use to answer it: the data it found, similar questions it's seen before, and any business terms that apply.
          </p>
          <div className="kb-question-input-row">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runPreview()}
              placeholder="e.g. What are the top selling categories?"
              className="kb-question-input"
            />
            <button className="kb-ask-btn" onClick={runPreview} disabled={!question.trim() || previewLoading}>
              <Send size={14} /> Ask
            </button>
          </div>
        </div>
        {/* Decorative illustration */}
        <div className="kb-question-decor">
          <div className="kb-decor-bubble">
            <div className="kb-decor-dot" /><div className="kb-decor-dot" /><div className="kb-decor-dot" />
          </div>
          <svg className="kb-decor-arrow" width="60" height="30" viewBox="0 0 60 30" fill="none">
            <path d="M5 25 Q30 5 55 15" stroke="var(--primary)" strokeWidth="1.5" strokeDasharray="3 3" fill="none" opacity="0.4" />
            <polygon points="52,12 58,16 52,19" fill="var(--primary)" opacity="0.4" />
          </svg>
          <p className="kb-decor-text">Ask anything<br/>about your data!</p>
        </div>

        {preview && (
          <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <p className="kb-preview-label">Data it found</p>
              <div className="code-block" style={{ maxHeight: 180, overflowY: "auto" }}>{preview.schema || "None"}</div>
            </div>
            {preview.past_queries && (
              <div>
                <p className="kb-preview-label">Similar questions before</p>
                <div className="code-block" style={{ maxHeight: 140, overflowY: "auto" }}>{preview.past_queries}</div>
              </div>
            )}
            {preview.glossary && (
              <div>
                <p className="kb-preview-label">Matching business terms</p>
                <div className="code-block">{preview.glossary}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {joins.length > 0 && (
        <div className="report-card">
          <p className="section-label"><GitMerge size={13} /> Datasets you can combine</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {joins.slice(0, 8).map((j, i) => (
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

      {/* Business Terms */}
      <div className="kb-terms-card">
        <div className="kb-terms-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div className="kb-terms-icon"><Layers size={18} color="var(--primary)" /></div>
            <div>
              <h3 className="kb-terms-title">Your Business Terms</h3>
              <p className="kb-terms-desc">Definitions you've taught the AI, so it doesn't have to guess your business rules.</p>
            </div>
          </div>
          <button className="kb-add-term-btn">
            <Plus size={14} /> Add Term
          </button>
        </div>

        <div className="kb-terms-search-wrap">
          <Search size={14} className="kb-terms-search-icon" />
          <input
            value={glossarySearch}
            onChange={(e) => { setGlossarySearch(e.target.value); setShowAllTerms(false); }}
            placeholder="Search your terms..."
            className="kb-terms-search"
          />
        </div>

        <div className="kb-terms-list">
          {displayedTerms.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: "12px 0" }}>No terms found.</p>}
          {displayedTerms.map(([term, def]) => (
            <div key={term} className="kb-term-row">
              <Layers size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div className="kb-term-content">
                <span className="kb-term-name">{term.replace(/_/g, " ")}</span>
                <span className="kb-term-def">{def}</span>
              </div>
              <button className="kb-term-menu">
                <MoreVertical size={16} />
              </button>
            </div>
          ))}
        </div>

        {totalTerms > TERMS_PER_PAGE && (
          <div className="kb-terms-footer">
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Showing {showAllTerms ? `1 to ${totalTerms}` : `1 to ${Math.min(TERMS_PER_PAGE, totalTerms)}`} of {totalTerms} terms
            </span>
            {!showAllTerms && (
              <button className="kb-view-all-btn" onClick={() => setShowAllTerms(true)}>
                View all terms <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, subtitle, color, bg }) {
  return (
    <div className="kb-stat-card" style={{ background: bg, borderColor: `${color}22` }}>
      <div className="kb-stat-icon" style={{ background: `${color}18`, color }}>
        {icon}
      </div>
      <div style={{ flex: 1 }}>
        <p className="kb-stat-label">{label}</p>
        <p className="kb-stat-value" style={{ color }}>{value}</p>
        <p className="kb-stat-subtitle">{subtitle}</p>
      </div>
      <ChevronRight size={16} color="var(--text-light)" />
    </div>
  );
}
