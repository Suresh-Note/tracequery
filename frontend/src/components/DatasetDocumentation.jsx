import { useState } from "react";
import { api } from "../api";

export default function DatasetDocumentation({ name }) {
  const [busy, setBusy] = useState(false);
  const [noteStatus, setNoteStatus] = useState("");
  async function saveDefinition(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setNoteStatus(""); setBusy(true);
    try {
      await api.documentDataset(name, values.get("kind"), values.get("term"), values.get("description"));
      setNoteStatus("Definition saved for this dataset."); form.reset();
    } catch (e) { setNoteStatus(e.message); }
    finally { setBusy(false); }
  }

  return <section className="dataset-docs">
    <h2>Document a metric or join for {name}</h2>
      <p>Use business definitions only. Saving the same term updates it. Replacing the dataset clears its notes.</p>
      <form onSubmit={saveDefinition}><fieldset disabled={busy}>
        <label>Type <select name="kind"><option value="metric">Metric</option><option value="join">Join</option></select></label>
        <label>Term <input name="term" required maxLength={100} /></label>
        <label>Definition <textarea name="description" required maxLength={500} /></label>
        <button className="btn-outline">Approve definition</button>
      </fieldset></form>
      {noteStatus && <p role="status">{noteStatus}</p>}
  </section>;
}
