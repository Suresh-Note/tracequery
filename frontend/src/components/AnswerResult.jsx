import { lazy, Suspense } from "react";
import SQLHighlight from "./SQLHighlight";

const Plot = lazy(() => import("./Plot"));

export default function AnswerResult({ reply }) {
  const { result, presentation } = reply;
  const chart = presentation?.chart;
  const labels = presentation?.labels ?? result.columns.map(column => column.replaceAll("_", " "));
  const numeric = result.columns.map((_, index) =>
    result.rows.some(row => typeof row[index] === "number") &&
    result.rows.every(row => row[index] == null || typeof row[index] === "number")
  );
  return <div className="analyst-result">
    <div className="answer-summary" role="status">
      <h3>{presentation?.headline ?? "Answer"}</h3>
      {presentation?.note && <p>{presentation.note}</p>}
    </div>
    {result.rows.length > 0 && (
      <div className={chart ? "answer-evidence with-chart" : "answer-evidence"}>
        <div className="csv-review-scroll">
          <table aria-label="Query results">
            <thead><tr>{labels.map((label, i) => (
              <th key={i} scope="col" className={numeric[i] ? "numeric" : undefined}>{label}</th>
            ))}</tr></thead>
            <tbody>{result.rows.map((row, i) => (
              <tr key={i}>{row.map((value, j) => (
                <td key={j} className={numeric[j] ? "numeric" : undefined}>{value ?? "—"}</td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
        {chart && <div className="answer-chart">
          <Suspense fallback={<p>Loading chart…</p>}>
            <Plot data={chart.data} layout={chart.layout} config={{responsive: true, displaylogo: false}}
              useResizeHandler style={{width: "100%"}} />
          </Suspense>
        </div>}
      </div>
    )}
    {reply.sql && <details className="answer-sql">
      <summary>View executed SQL</summary>
      <pre className="code-block"><SQLHighlight sql={reply.sql} /></pre>
    </details>}
    {reply.documentation?.length > 0 && <p>Definitions used as context: {reply.documentation.join(", ")}</p>}
  </div>;
}
