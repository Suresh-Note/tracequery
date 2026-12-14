import { useEffect, useState } from "react";
import { api } from "../api";

export default function BatchImport({ files, tables = [], onBack, onExplore, onIngested, renderOptions }) {
  const [items, setItems] = useState(() => files.map((file, id) => ({
    id, file, status: "Waiting", replacements: {}, removeDuplicates: false,
  })));
  const [editing, setEditing] = useState(null);
  const [running, setRunning] = useState(false);
  function update(id, changes) {
    setItems(prev => prev.map(item => item.id === id ? {...item, ...changes} : item));
  }
  async function auditFile(file, id, active = () => true) {
    update(id, {status: "Checking", error: ""});
    try {
      const audit = await api.checkData(file);
      if (active()) update(id, {audit, status: "Ready"});
    } catch (e) {
      if (active()) update(id, {status: "Check failed", error: e.message});
    }
  }
  useEffect(() => {
    let active = true;
    async function checkFiles() {
      for (const [id, file] of files.entries()) {
        if (!active) break;
        await auditFile(file, id, () => active);
      }
    }
    checkFiles();
    return () => { active = false; };
  }, [files]);

  const targets = items.filter(i => i.audit).map(i => i.audit.target_table);
  const collisions = targets.filter((name, i) => targets.indexOf(name) !== i);
  const imported = items.filter(i => i.status === "Imported");
  const ready = items.filter(i => i.status === "Ready" || i.status === "Import failed");
  const canImport = ready.length > 0 && ready.length + imported.length === items.length && !collisions.length;
  async function importReady() {
    setRunning(true);
    try {
      for (const item of ready) {
        update(item.id, {status: "Importing", error: ""});
        try {
          const result = await api.clean(item.file, item.removeDuplicates, item.replacements, ...(item.allowActiveBlank ? [true] : []));
          update(item.id, {status: "Imported", result});
        } catch (e) { update(item.id, {status: "Import failed", error: e.message}); }
      }
    } finally { setRunning(false); onIngested?.(); }
  }
  const item = items.find(i => i.id === editing);
  if (item) return renderOptions(item, options => { update(item.id, options); setEditing(null); });
  return <div className="workspace-page">
    <header className="workspace-heading"><div><h1>Import related files</h1>
      <p>Each file becomes a dataset. Review cleaning options individually, then import them together.</p></div></header>
    <section className="report-card">
      {items.map(i => <div key={i.id} className="batch-file">
        <div><strong>{i.file.name}</strong><p aria-live="polite">{i.status}{i.audit && ` · ${i.audit.raw_rows} rows · ${i.audit.total_missing} empty cells`}</p>
          {i.error && <p role="alert">{i.error}</p>}
          {i.audit && !i.result && tables.some(t => t.table_name === i.audit.target_table) &&
            <p>Importing this file will replace the saved dataset <strong>{i.audit.target_table}</strong>.</p>}
          {i.result?.warnings?.map(w => <p key={w}>{w}</p>)}</div>
        {onExplore && i.result && <button className="btn-outline" disabled={running} onClick={() => onExplore(i.result.table_name)}>Explore {i.result.table_name}</button>}
        {i.audit && !i.result && <button className="btn-outline" disabled={running} onClick={() => setEditing(i.id)}>Cleaning options</button>}
        {i.status === "Check failed" && <button className="btn-outline" onClick={() => auditFile(i.file, i.id)}>Retry check</button>}
        {!i.result && !running && <button className="btn-outline" aria-label={`Remove ${i.file.name} from batch`}
          onClick={() => setItems(prev => prev.filter(current => current.id !== i.id))}>Remove</button>}
      </div>)}
      {collisions.length > 0 && <p role="alert">These files share a dataset name ({[...new Set(collisions)].join(", ")}). Remove one copy or rename the files before importing.</p>}
      <div className="batch-actions">
        <button className="btn-outline" disabled={running} onClick={onBack}>Back to import</button>
        {ready.length > 0 && <button className="btn-primary" disabled={running || !canImport} onClick={importReady}>Import {ready.length} {ready.length === 1 ? "file" : "files"}</button>}
      </div>
    </section>
  </div>;
}
