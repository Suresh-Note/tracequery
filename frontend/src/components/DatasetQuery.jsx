import { useEffect, useState } from "react";
import { Check, Database } from "lucide-react";
import DatasetDocumentation from "./DatasetDocumentation";
import Analyst from "./Analyst";
import { api } from "../api";

export default function DatasetQuery({ tables, initialName = "", loading, errorLoading, refresh }) {
  const [selected, setSelected] = useState(initialName);
  const name = tables.length === 1 ? tables[0].table_name
    : tables.some(t => t.table_name === selected) ? selected : "";
  const [docs, setDocs] = useState(() => window.location.hash === "#documentation");
  const [sqlOpen, setSqlOpen] = useState(false);
  useEffect(() => {
    const syncView = () => setDocs(window.location.hash === "#documentation");
    window.addEventListener("hashchange", syncView);
    return () => window.removeEventListener("hashchange", syncView);
  }, []);
  const [handoff, setHandoff] = useState(null);
  function selectDataset(dataset, next = null) {
    setSelected(dataset); setHandoff(next); setDraft(null); setResult(null); setError("");
  }
  const [draft, setDraft] = useState(null);
  const sql = draft ?? `SELECT * FROM "dataset_${name}" LIMIT 25`;
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return <p role="status">Loading datasets…</p>;
  if (errorLoading) return <p role="alert">Couldn’t load datasets. <button onClick={refresh}>Retry</button></p>;
  if (!tables.length) return <section className="analyst-workspace"><h1>Ask a question</h1><a href="/import">Import a dataset to begin</a></section>;

  async function run() {
    setBusy(true);
    setResult(null);
    setError("");
    try { setResult(await api.queryDataset(name, sql)); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="analyst-workspace">
    <h1>{docs ? "Dataset documentation" : "Ask a question"}</h1>
    <div className="analyst-toolbar">
      <nav aria-label="Analyst views">
        <a href="#chat" aria-current={!docs ? "page" : undefined}>Chat</a>
        <a href="#documentation" aria-current={docs ? "page" : undefined}>Documentation</a>
      </nav>
      {!docs && <button type="button" className="btn-outline" disabled={!name}
        aria-controls="sql-editor" aria-expanded={sqlOpen} onClick={() => setSqlOpen(open => !open)}>SQL editor</button>}
    </div>
    {tables.length > 1 && <fieldset className="dataset-picker" disabled={busy}>
      <legend>Choose a dataset</legend>
      <div className="dataset-choices">
        {tables.map(({table_name, row_count}) => (
          <button type="button" key={table_name} aria-pressed={name === table_name}
            onClick={() => {
              if (name === table_name) return;
              selectDataset(table_name);
            }}>
            <Database size={18} aria-hidden="true" />
            <span>{table_name}
              {row_count != null && <small>{row_count.toLocaleString()} {row_count === 1 ? "row" : "rows"}</small>}
            </span>
            {name === table_name && <Check size={17} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </fieldset>}
    {docs && !name && <p>Select a dataset to document its metrics and joins.</p>}
    {name && <div hidden={!docs}><DatasetDocumentation key={name} name={name} /></div>}
    {name && <section id="sql-editor" hidden={docs || !sqlOpen}><fieldset disabled={busy}>
      <label>Read-only SQL <textarea value={sql} rows={3}
        onChange={e => {setDraft(e.target.value); setResult(null); setError("");}} /></label>
      <button className="btn-primary" disabled={!tables.some(t => t.table_name === name) || !sql.trim()} onClick={run}>Run query</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {result && <div className="csv-review-scroll"><p>{result.row_count} rows returned</p>
      <table><thead><tr>{result.columns.map((c,i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{result.rows.map((row,i) => <tr key={i}>{row.map((v,j) => <td key={j}>{v ?? "—"}</td>)}</tr>)}</tbody>
      </table></div>}
    </section>}
    {name && <div hidden={docs}><Analyst key={name} name={name} handoff={handoff} selectDataset={selectDataset} /></div>}
  </section>;
}
