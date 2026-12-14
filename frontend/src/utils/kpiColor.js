// Maps a report KPI's color_class (from the backend's report_metrics.py /
// overall_report.py) to a CSS custom property. Previously defined inline,
// identically, in both OverallAnalysisPage.jsx and HistoryPage.jsx.
export function kpiColor(colorClass) {
  return (
    {
      accent: "var(--primary)",
      good: "var(--success)",
      bad: "var(--danger)",
      warn: "var(--warning)",
    }[colorClass] || "var(--text)"
  );
}
