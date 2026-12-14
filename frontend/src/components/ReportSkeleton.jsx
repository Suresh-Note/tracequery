export default function ReportSkeleton() {
  return (
    <div className="crp-results" aria-busy="true" aria-label="Loading report">
      {/* SQL skeleton */}
      <div className="crp-section">
        <div className="crp-section-header">
          <div className="skeleton-line skeleton-title" style={{ width: 130 }} />
          <div className="skeleton-line" style={{ width: 80, height: 28, borderRadius: 6 }} />
        </div>
        <div style={{ background: "var(--code-bg)", borderRadius: "var(--radius-sm)", padding: 18, display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="skeleton-line" style={{ width: "70%", background: "rgba(255,255,255,0.08)" }} />
          <div className="skeleton-line" style={{ width: "50%", background: "rgba(255,255,255,0.06)" }} />
          <div className="skeleton-line" style={{ width: "85%", background: "rgba(255,255,255,0.08)" }} />
          <div className="skeleton-line" style={{ width: "40%", background: "rgba(255,255,255,0.06)" }} />
        </div>
      </div>

      {/* Result skeleton */}
      <div className="crp-section">
        <div className="crp-section-header">
          <div className="skeleton-line skeleton-title" style={{ width: 120 }} />
          <div className="skeleton-line" style={{ width: 140, height: 16 }} />
        </div>
        <div className="result-split">
          <div className="result-split-table">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                <div className="skeleton-line" style={{ width: 40 }} />
                <div className="skeleton-line" style={{ flex: 1 }} />
                <div className="skeleton-line" style={{ width: 80 }} />
              </div>
            ))}
          </div>
          <div className="result-split-chart">
            <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 140, padding: "10px 0" }}>
              {[60, 90, 120, 70, 50].map((h, i) => (
                <div key={i} className="skeleton-line" style={{ width: 30, height: h, borderRadius: 4 }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Insight skeleton */}
      <div className="crp-insight-card" style={{ opacity: 0.6 }}>
        <div className="crp-insight-content" style={{ flex: 1 }}>
          <div className="skeleton-line skeleton-title" style={{ width: 90, marginBottom: 10 }} />
          <div className="skeleton-line skeleton-body" style={{ width: "90%" }} />
          <div className="skeleton-line skeleton-body short" style={{ width: "60%" }} />
        </div>
        <div style={{ width: 84, height: 84, borderRadius: "50%", background: "var(--border)", opacity: 0.3 }} />
      </div>
    </div>
  );
}
