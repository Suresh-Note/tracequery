import { useState } from "react";
import { ArrowRight, ArrowUpRight, Database, FileChartColumn, FolderOpen, Plus, Search, Table2 } from "lucide-react";

export default function WorkspacePage({ tables, loading, error, refresh, navigate, ask }) {
  const [search, setSearch] = useState("");
  const listed = tables.filter(t => t.table_name.toLowerCase().includes(search.trim().toLowerCase()));
  const rowCount = tables.reduce((total, t) => total + Number(t.row_count || 0), 0);
  return (
    <main className="workspace-home">
      <header className="workspace-heading">
        <div><h1>Your workspace</h1><p>Explore datasets and return to your reports.</p></div>
        <button className="btn-primary" onClick={() => navigate("ingestion")}><Plus size={17} />Import data</button>
      </header>
      <div className="workspace-actions">
        <button className="workspace-feature" onClick={() => tables.length ? ask("") : navigate("ingestion")} disabled={loading || Boolean(error)}>
          <span className="feature-symbol"><Database /></span>
          <strong>{tables.length ? "Ask your data" : "Add your first dataset"}</strong>
          <span>{tables.length ? "Explore a business question using your uploaded data." : "Import a CSV or Excel file to start exploring."}</span>
          <ArrowRight className="feature-arrow" size={22} />
        </button>
        <div className="workspace-shortcuts">
          <button onClick={() => navigate("quality")}><FileChartColumn /><span>Analyst quality<small>View evaluation scores and request metrics</small></span><ArrowUpRight size={16} /></button>
          <button onClick={() => navigate("history")}><FolderOpen /><span>Saved reports<small>Reopen or download an analysis</small></span><ArrowUpRight size={16} /></button>
        </div>
      </div>
      <section className="dataset-library" aria-labelledby="library-title">
        <header><div><h2 id="library-title">Dataset library</h2>
          {!loading && !error && <p>{tables.length.toLocaleString()} datasets · {rowCount.toLocaleString()} total rows</p>}</div>
          <label className="library-search"><Search size={16} /><input type="search" aria-label="Search datasets" placeholder="Search datasets" value={search} onChange={e => setSearch(e.target.value)} /></label>
        </header>
        {loading ? <p className="library-state" role="status">Loading datasets…</p> : error ?
          <div className="library-state" role="alert">Couldn’t load your datasets. <button onClick={refresh}>Retry</button></div> :
          listed.length ? <ul>{listed.map(t => <li key={t.table_name}>
            <Table2 size={19} /><span><strong>{t.table_name}</strong><small>{Number(t.row_count || 0).toLocaleString()} rows</small></span>
            <button onClick={() => ask(t.table_name)} aria-label={`Explore ${t.table_name}`}>Explore <ArrowRight size={14} /></button>
          </li>)}</ul> : <p className="library-state">{search ? "No datasets match your search." : "Your imported datasets will appear here."}</p>}
      </section>
    </main>
  );
}
