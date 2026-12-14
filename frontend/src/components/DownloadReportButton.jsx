import { Download } from "lucide-react";
import { api } from "../api";
import { useState } from "react";

export default function DownloadReportButton({ reportId, className = "btn-outline" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!reportId) return null;
  return (
    <><button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true); setError("");
        try { await api.downloadReport(reportId); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
      }}
      style={{ textDecoration: "none" }}
    >
      <Download size={14} /> Download Report
    </button>{error && <span role="alert">{error}</span>}</>
  );
}
