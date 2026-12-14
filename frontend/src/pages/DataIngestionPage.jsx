import { useState, useRef } from "react";
import { UploadCloud, AlertTriangle, CheckCircle2, Database, RefreshCw, ArrowRight, FileWarning, Trash2, Download } from "lucide-react";
import { api } from "../api";
import { AffectedRows, RecordTable, SavedCsvReview } from "../components/CsvReview";
import BatchImport from "../components/BatchImport";

const STEPS = ["Upload", "Review", "Clean", "Saved"];

export default function DataIngestionPage({ tables, onIngested, onExplore, batchItem, saveOptions }) {
  const [step, setStep] = useState(batchItem ? 1 : 0);
  const [file, setFile] = useState(batchItem?.file || null);
  const [audit, setAudit] = useState(batchItem?.audit || null);
  const [removeDuplicates, setRemoveDuplicates] = useState(batchItem?.removeDuplicates || false);
  const [replacements, setReplacements] = useState(batchItem?.replacements || {});
  const [batch, setBatch] = useState(null);
  const [allowActiveBlank, setAllowActiveBlank] = useState(batchItem?.allowActiveBlank || false);
  function changeReplacement(column, value) {
    setReplacements(previous => {
      const next = { ...previous, [column]: value };
      if (value === null) delete next[column];
      return next;
    });
  }
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef();

  const [deletingTable, setDeletingTable] = useState(null);

  const reset = () => { setStep(0); setFile(null); setAudit(null); setResult(null); setError(""); };

  const deleteTable = async (tableName) => {
    if (!window.confirm(`Permanently delete "${tableName}"? This removes the saved table — it cannot be undone.`)) return;
    setDeletingTable(tableName);
    try {
      await api.deleteDataset(tableName);
      onIngested?.();
    } catch (e) {
      setError(e.message || `Failed to delete ${tableName}.`);
    } finally {
      setDeletingTable(null);
    }
  };

  const handleFile = async (f) => {
    if (!f || busy) return;
    setRemoveDuplicates(false);
    setReplacements({});
    setAllowActiveBlank(false);
    setFile(f);
    setError("");
    setBusy(true);
    try {
      const data = await api.checkData(f);
      setAudit(data);
      setStep(1);
    } catch (e) {
      setError(e.message || "Failed to audit file.");
    } finally {
      setBusy(false);
    }
  };

  const runClean = async () => {
    if (saveOptions) { saveOptions({removeDuplicates, replacements, allowActiveBlank}); return; }
    setBusy(true);
    setError("");
    setStep(2);
    try {
      const cleaned = await api.clean(file, removeDuplicates, replacements, ...(allowActiveBlank ? [true] : []));
      setResult(cleaned);
      setStep(3);
      onIngested?.();
    } catch (e) {
      setError(e.message || "Failed to clean/ingest file.");
      setStep(1);
    } finally {
      setBusy(false);
    }
  };

  const scoreColor = (v) => (v >= 80 ? "var(--success)" : v >= 50 ? "var(--warning)" : "var(--danger)");
  function chooseFiles(files) {
    if (busy || !files?.length) return;
    if (files.length === 1) { handleFile(files[0]); return; }
    setBatch(Array.from(files));
  }
  if (batch) return <BatchImport files={batch} tables={tables} onBack={() => setBatch(null)} onIngested={onIngested} onExplore={onExplore}
    renderOptions={(item, save) => <DataIngestionPage key={item.id} batchItem={item} saveOptions={save} />} />;

  const missingColumns = audit?.missing_by_column || [];
  const statusGroups = Object.entries(audit?.end_date_by_status || {});
  const activeGroup = audit?.end_date_by_status?.active;
  const countFor = entry => removeDuplicates ? entry.unique_missing ?? entry.missing : entry.missing;
  const expected = allowActiveBlank && activeGroup ? (removeDuplicates ? activeGroup.unique_count : activeGroup.count) : 0;
  const toFill = missingColumns.reduce((n, entry) => n + (replacements[entry.column]?.trim() ? countFor(entry) : 0), 0);
  const toReview = missingColumns.reduce((n, entry) => n + countFor(entry), 0) - expected - toFill;
  const ruleColumn = column => ["end_date", "status"].includes(audit?.header_changes?.[column] ?? column);

  return (
    <div className="workspace-page">
      <header className="workspace-heading"><div><h1>{batchItem ? "File cleaning options" : "Import data"}</h1><p>{batchItem ? file.name : "Preview and clean CSV or Excel files before saving them."}</p></div></header>


      <ol className="import-steps" aria-label="Import progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={i < step ? "completed" : ""}>
            <span className="step-number">{i < step ? <CheckCircle2 size={16} aria-hidden="true" /> : i + 1}</span>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="error-msg" style={{ marginBottom: 18, display: "flex", gap: 8, alignItems: "center" }}>
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {step === 0 && (
        <><button type="button" disabled={busy} onClick={() => fileInputRef.current?.click()}
          className={`import-upload ${dragActive ? "drag-active" : ""}`}
          onDragOver={e => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={e => { e.preventDefault(); setDragActive(false); chooseFiles(e.dataTransfer.files); }}
        >
          <UploadCloud className="import-upload-icon" size={30} aria-hidden="true" />
          <span><strong>{busy ? "Checking files…" : "Choose or drop one or more files"}</strong>
            <small>CSV or XLSX · First worksheet for Excel files</small></span>
        </button>
          <input ref={fileInputRef} type="file" multiple accept=".csv,.xlsx" hidden onChange={(e) => chooseFiles(e.target.files)} />
        </>
      )}

      {step === 0 && tables?.length > 0 && (
        <div className="report-card" style={{ marginTop: 24 }}>
          <p className="section-label"><Database size={13} /> Existing datasets ({tables.length})</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {tables.map((t) => (
              <div key={t.table_name} className="dataset-action-row">
                <span>{t.table_name}</span>
                {onExplore && <button className="btn-outline" onClick={() => onExplore(t.table_name)}>Explore</button>}
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{(t.row_count || 0).toLocaleString()} rows</span>
                <SavedCsvReview tableName={t.table_name} />
                <button
                  className="icon-btn"
                  title={`Delete ${t.table_name}`}
                  onClick={() => deleteTable(t.table_name)}
                  disabled={deletingTable === t.table_name}
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === 1 && audit && (
        <div>
          <div className="card-like" style={{ background: "var(--card-bg)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: 26, marginBottom: 20, boxShadow: "var(--shadow-sm)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 24, marginBottom: 20 }}>
              <div style={{ textAlign: "center", flexShrink: 0 }}>
              <p style={{ fontSize: 40, fontWeight: 800, fontFamily: "var(--font-display)", margin: 0, color: scoreColor(audit.health_score) }}>{audit.health_score}%</p>
                <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "2px 0 0" }}>Cells with a recorded value</p>
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: "0 0 4px" }}>{audit.filename}</h3>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
                  {audit.raw_rows?.toLocaleString()} rows &times; {audit.raw_cols} columns
                </p>
              </div>
            </div>

            <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 20 }}>
              <div className="stat-box">
                <div className="v" style={{ color: audit.duplicate_count > 0 ? "var(--warning)" : "var(--success)" }}>{audit.duplicate_count}</div>
                <div className="k">Duplicate rows</div>
              </div>
              <div className="stat-box">
                <div className="v" style={{ color: audit.total_missing > 0 ? "var(--warning)" : "var(--success)" }}>{audit.total_missing}</div>
                <div className="k">Missing values</div>
              </div>
              <div className="stat-box">
                <div className="v" style={{ color: audit.messy_columns?.length > 0 ? "var(--warning)" : "var(--success)" }}>{audit.messy_columns?.length || 0}</div>
                <div className="k">Messy column names</div>
              </div>
            </div>

            {audit.missing_by_column?.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <p style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                  <FileWarning size={13} /> Missing values by column
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {audit.missing_by_column.map((m) => (
                    <div key={m.column} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                      <span style={{ width: 160, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.column}</span>
                      <div style={{ flex: 1, height: 6, background: "var(--hover-bg)", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ width: `${m.percentage}%`, height: "100%", background: "var(--warning)" }} />
                      </div>
                      <span style={{ color: "var(--text-muted)", width: 90, textAlign: "right" }}>{m.missing} ({m.percentage}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audit.messy_columns?.length > 0 && (
              <div style={{ marginBottom: 4 }}>
                <p style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Messy column names detected</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {audit.messy_columns.map((c) => (
                    <span key={c} style={{ fontSize: 12, padding: "4px 10px", background: "rgba(245,158,11,0.12)", color: "var(--warning)", borderRadius: 999, fontFamily: "monospace" }}>{c}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {audit.column_types && <section className="csv-review">
            <h3>Preview before import</h3>
            <p>Approve the column names and inferred types below. Spaces around values will be trimmed. Blank cells stay empty unless you choose a replacement.</p>
            {tables?.some(t => t.table_name === audit.target_table) && <p role="alert">Importing will replace the saved dataset {audit.target_table}.</p>}
            <div className="csv-review-scroll"><table>
              <thead><tr>{audit.review_columns.map(c => <th key={c}>{c}<br/><small>{audit.column_types[c]}</small></th>)}</tr></thead>
              <tbody>{audit.preview.map((row, i) => <tr key={i}>{row.map((v,j) => <td key={j}>{v ?? "—"}</td>)}</tr>)}</tbody>
            </table></div>
          </section>}
          <AffectedRows audit={audit} />
          {audit.missing_by_column?.length > 0 && <section className="csv-review">
            <h3>Review missing values</h3>
            {statusGroups.length > 0 && <section><h4>Blank end dates by rental status</h4>
              <p>Counts cover the uploaded file. Select a group to inspect up to ten original records.</p>
              {statusGroups.map(([status, group]) => <details key={status}>
                <summary>{status} · {group.count} blank end dates</summary>
                <RecordTable columns={audit.review_columns} records={group.records} />
              </details>)}
              {activeGroup && <label><input type="checkbox" checked={allowActiveBlank}
                disabled={Object.keys(replacements).some(ruleColumn)}
                onChange={e => setAllowActiveBlank(e.target.checked)} /> Allow a blank end date when status is active</label>}
              {activeGroup && <p>This rule keeps active end dates empty and flags other blank end dates for review.
                To approve it, choose “Keep empty” for status and end date.</p>}
            </section>}
            <p aria-live="polite"><strong>After cleaning</strong> · {expected} expected blanks · {toReview} cells needing review · {toFill} cells to replace</p>
            <p>Keep blanks unless a replacement is valid for every empty cell in the column.</p>
            {audit.missing_by_column.map(({ column, missing, kind, examples = [] }, i) => {
              const replace = Object.hasOwn(replacements, column);
              const numeric = kind === "number" || kind === "integer";
              return <div className="blank-rule" key={column}>
                <label><strong>{column}</strong> · {missing.toLocaleString()} empty
                  <select disabled={allowActiveBlank && ruleColumn(column)} aria-label={`Empty values in ${column}`} value={replace ? "replace" : "keep"}
                    onChange={e => changeReplacement(column, e.target.value === "keep" ? null : "")}>
                    <option value="keep">Keep empty</option><option value="replace">Replace with value</option>
                  </select>
                </label>
                {replace && <label>Replacement for {column}
                  <input type={kind === "date" ? "date" : numeric ? "number" : "text"} step={kind === "integer" ? "1" : "any"}
                    list={`replacement-examples-${i}`} value={replacements[column]}
                    onChange={e => changeReplacement(column, e.target.value)} />
                  <datalist id={`replacement-examples-${i}`}>{examples.map(v => <option key={v} value={v} />)}</datalist>
                </label>}
              </div>;
            })}
          </section>}
          <label style={{ display: "block", marginBottom: 12 }}>
            <input type="checkbox" checked={removeDuplicates} onChange={e => setRemoveDuplicates(e.target.checked)} />
            {" "}Remove identical rows after cleaning
          </label>
          <p aria-live="polite">{removeDuplicates
            ? `${audit.duplicates_after_cleaning ?? audit.duplicate_count} duplicate copies will be removed. ${audit.raw_rows - (audit.duplicates_after_cleaning ?? audit.duplicate_count)} records will be kept.`
            : `All ${audit.raw_rows.toLocaleString()} records will be kept.`} {Object.keys(replacements).length ? "Selected replacements apply to empty cells in the retained rows." : "Missing values stay empty."}</p>
          <button className="btn-primary" style={{ width: "100%", justifyContent: "center", padding: "13px 0", fontSize: 14 }} onClick={runClean} disabled={busy || Object.values(replacements).some(v => !v.trim())}>
            {saveOptions ? "Save cleaning options" : busy ? "Cleaning..." : <>Clean & Ingest Data <ArrowRight size={15} /></>}
          </button>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 0", gap: 16 }}>
          <div className="spinner" style={{ width: 40, height: 40 }} />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Cleaning columns and loading records into the database...</p>
        </div>
      )}

      {step === 3 && result && (
        <div>
          <div style={{ background: "var(--card-bg)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: 26, boxShadow: "var(--shadow-sm)" }}>
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              {result.warnings?.map(message => <p key={message} role="alert">{message}</p>)}
              {Object.entries(result.filled_by_column || {}).map(([column, count]) => <p key={column}>{column} · {count.toLocaleString()} empty cells replaced</p>)}
              <p style={{ fontSize: 40, fontWeight: 800, fontFamily: "var(--font-display)", margin: 0, color: "var(--success)" }}>{result.quality_score}%</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "2px 0 0" }}>Cells with a recorded value</p>
            </div>
            <div className="stat-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
              <div className="stat-box"><div className="v">{result.raw_rows?.toLocaleString()} → {result.cleaned_rows?.toLocaleString()}</div><div className="k">Rows before → after</div></div>
              <div className="stat-box"><div className="v">{result.duplicates_removed}</div><div className="k">Duplicates removed</div></div>
              <div className="stat-box"><div className="v">{result.missing_remaining}</div><div className="k">Missing cells retained</div>{result.needs_review != null && <small>{result.expected_blanks} expected · {result.needs_review} needing review</small>}</div>
              <div className="stat-box"><div className="v" style={{ display: "flex", alignItems: "center", gap: 6 }}><Database size={16} /> {result.table_name}</div><div className="k">Ingested table</div></div>
            </div>
          </div>

          {result.cleaned_filename && <SavedCsvReview filename={result.cleaned_filename} />}

          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            {onExplore && <button className="btn-primary" onClick={() => onExplore(result.table_name)}>Explore dataset <ArrowRight size={15} /></button>}
            <button className="btn-outline" style={{ flex: 1, justifyContent: "center" }} onClick={reset}><RefreshCw size={14} /> Ingest another file</button>
            {result.cleaned_filename && (
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1, justifyContent: "center", textDecoration: "none" }}
                onClick={() => api.downloadCleaned(result.cleaned_filename).catch(e => setError(e.message))}
                title="Download the cleaned data as a CSV file"
              >
                <Download size={14} /> Download cleaned CSV
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
