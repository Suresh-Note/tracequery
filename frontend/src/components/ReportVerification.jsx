export default function ReportVerification({ report }) {
  if (report.sql === "(multi-step)") {
    return <p role="alert" className="error-message">This saved summary has no underlying result table. Run the question again to inspect the figures and SQL.</p>;
  }
  const check = report.verification;
  if (!check || (check.passed && !check.requires_review)) return null;
  const reasons = check.review_reasons || [...(check.issues || []), ...(check.sanity_issues || [])];
  return <section className="warning-banner" role="alert"><div>
    <strong>Review the SQL and result table before using this answer.</strong>
    {reasons.length > 0 && <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
  </div></section>;
}
