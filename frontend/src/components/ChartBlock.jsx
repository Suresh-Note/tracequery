import Plot from "./Plot";

// Some server-built figures (e.g. the column-profile histograms) bake their
// title into layout.title instead of passing it as a separate prop. Plotly
// renders that title inside the figure's own top margin, which we squeeze to
// 10px below for chart-area space — so an in-figure title gets clipped. Pull
// it out and render it via the same HTML header used everywhere else instead.
function layoutTitleText(layout) {
  const t = layout?.title;
  if (!t) return null;
  return typeof t === "string" ? t : t.text || null;
}

export default function ChartBlock({ chartJson, title, height = 230 }) {
  let chart;
  try {
    chart = typeof chartJson === "string" ? JSON.parse(chartJson) : chartJson;
  } catch {
    return null;
  }
  if (!chart?.data) return null;

  // Horizontal bars put category text (not short numeric ticks) on the y-axis —
  // give those charts more left margin so labels like "Taylor Swift" don't clip.
  const isHorizontalBar = chart.data.some((t) => t.type === "bar" && t.orientation === "h");
  const marginLeft = isHorizontalBar ? 90 : 46;
  const displayTitle = title || layoutTitleText(chart.layout);

  return (
    <div className="chart-block">
      {displayTitle && <p className="chart-block-title">{displayTitle}</p>}
      <Plot
        data={chart.data}
        layout={{
          ...chart.layout,
          title: undefined,
          autosize: true,
          height,
          paper_bgcolor: "rgba(0,0,0,0)",
          plot_bgcolor: "rgba(0,0,0,0)",
          margin: { l: marginLeft, r: 12, t: 10, b: 42 },
          font: { family: "Times New Roman, Times, serif", size: 10.5, color: "var(--text-muted)" },
        }}
        useResizeHandler
        style={{ width: "100%", height }}
        config={{ displaylogo: false, responsive: true }}
      />
    </div>
  );
}
