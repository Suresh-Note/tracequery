import { useState } from "react";
import { api } from "../api";
import { Eye } from "lucide-react";

export function RecordTable({ columns, records }) {
  return <div className="csv-review-scroll" tabIndex={0} aria-label="Scrollable data preview">
    <table><thead><tr><th scope="col">Record</th>{columns.map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead>
      <tbody>{records.map(({ number, values }) => <tr key={number}><th scope="row">{number}</th>
        {values.map((value, i) => <td key={columns[i]} className={value == null ? "missing-cell" : undefined} aria-label={value == null || value === "" ? "Empty value" : undefined}>{value ?? ""}</td>)}
      </tr>)}</tbody></table>
  </div>;
}

export function AffectedRows({ audit }) {
  return <details className="csv-review"><summary>Review affected rows</summary>
    {(audit.review || []).length === 0 && <p>No rows flagged by the cleaning checks.</p>}
    {audit.review?.map(group => <section key={group.label}>
      <h3>{group.label} ({group.count.toLocaleString()})</h3>
      <p>Showing {group.records.length} of {group.count.toLocaleString()} flagged records with their cleaned values. Record numbers follow the original data order.</p>
      <RecordTable columns={audit.review_columns} records={group.records} />
    </section>)}
  </details>;
}

export function SavedCsvReview({ filename, tableName }) {
  const [opened, setOpened] = useState(false);
  const [page, setPage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load(offset) {
    setBusy(true);
    setError("");
    try {
      const data = tableName ? await api.reviewDataset(tableName, offset) : await api.reviewCleaned(filename, offset);
      setPage({ ...data, offset });
    }
    catch (e) { setError(e.message || "Unable to read the CSV."); }
    finally { setBusy(false); }
  }
  const label = tableName ? `Review ${tableName}` : undefined;
  return <>
    <button className={tableName ? "icon-btn" : "btn-outline"} aria-label={label} title={label} aria-expanded={opened} onClick={() => {
      setOpened(!opened);
      if (!opened && !page && !busy) load(0);
    }}>{tableName ? <Eye size={15} /> : opened ? "Close CSV review" : "Review cleaned CSV"}</button>
    {opened && <div className="csv-review dataset-review-panel" aria-busy={busy}>
      {busy && <p role="status">Reading CSV…</p>}
      {error && <p role="alert">{error} <button onClick={() => load(page?.offset || 0)}>Reload current page</button></p>}
      {page && <><h3>{tableName || filename}</h3>
        <p>{page.rows.length ? `Records ${page.offset + 1}–${page.offset + page.rows.length}` : "This CSV contains only column headers."}</p>
        <RecordTable columns={page.columns} records={page.rows.map((values, i) => ({ number: page.offset + i + 1, values }))} />
        <div className="csv-review-controls">
          <button className="btn-outline" disabled={busy || page.offset === 0} onClick={() => load(Math.max(0, page.offset - 25))}>Previous</button>
          <button className="btn-outline" disabled={busy || !page.has_more} onClick={() => load(page.offset + 25)}>Next</button>
        </div>
      </>}
    </div>}
  </>;
}
