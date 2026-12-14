import { Component } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", padding: "60px 24px", textAlign: "center",
        minHeight: 300, gap: 16,
      }}>
        <div style={{
          width: 56, height: 56, borderRadius: 14,
          background: "rgba(194,59,47,0.1)", display: "flex",
          alignItems: "center", justifyContent: "center",
        }}>
          <AlertTriangle size={28} color="var(--danger)" />
        </div>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Something went wrong</h2>
        <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-muted)", maxWidth: 400, lineHeight: 1.5 }}>
          An unexpected error occurred while rendering this section. Try refreshing the page.
        </p>
        <button
          className="btn-outline"
          onClick={() => { this.setState({ hasError: false, error: null }); }}
          style={{ marginTop: 4 }}
        >
          <RefreshCw size={14} /> Try again
        </button>
      </div>
    );
  }
}
