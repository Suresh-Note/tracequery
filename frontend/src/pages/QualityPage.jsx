import { useEffect, useState } from "react";
import { api } from "../api";

export default function QualityPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setError(""); setData(null);
    api.quality().then(result => { if (current) setData(result); })
      .catch(e => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [revision]);
  const activity = data?.activity;
  return <main className="workspace-page">
    <header className="workspace-heading"><h1>Analyst quality</h1>
      <button className="btn-outline" onClick={() => setRevision(n => n + 1)}>Refresh</button></header>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading measurements…</p>}
    {data && <>
      <section className="report-card"><h2>Your analyst requests</h2>
        {activity?.requests ? <dl className="quality-metrics">{[
          ["Requests", activity.requests], ["Clarifications", activity.clarifications],
          ["Failures", activity.failures], ["Average latency (ms)", activity.latency_ms],
          ["Reported input tokens", activity.input_tokens], ["Reported output tokens", activity.output_tokens]
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value?.toLocaleString() ?? "Unreported"}</dd></div>)}</dl>
        : <p>Ask a business question to see your first request here.</p>}
      </section>
      <section className="report-card"><h2>Sales benchmark</h2><p>Saved live evaluations on the synthetic sales dataset. Each score shows passed cases out of applicable cases.</p>
        {data.benchmarks.length ? <div className="csv-review-scroll"><table><thead><tr>
          {["Version", "Model", "SQL result", "Routing", "Headline facts"].map(label => <th key={label}>{label}</th>)}
        </tr></thead><tbody>{data.benchmarks.map(run => <tr key={run.version}><td>{run.version}</td><td>{run.model}</td>
          <td>{run.scores.sql_result}</td><td>{run.scores.clarification}</td><td>{run.scores.final_answer}</td></tr>)}</tbody></table></div>
        : <p>No saved benchmark runs.</p>}
      </section></>}
  </main>;
}
