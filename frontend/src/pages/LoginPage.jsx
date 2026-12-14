import { useState } from "react";
import { Activity, ArrowRight, Eye, EyeOff } from "lucide-react";
import { api, CONNECTION_MESSAGE } from "../api";
import "./LoginPage.css";

function PasswordField({ id, label, newPassword = false }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-password">
        <input
          id={id}
          type={visible ? "text" : "password"}
          name={id}
          autoComplete={newPassword ? "new-password" : "current-password"}
          minLength={newPassword ? 8 : undefined}
          maxLength={72}
          required
        />
        <button
          type="button"
          className="auth-eye"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default function LoginPage({ onLoggedIn, onRetrySession, onUseAnotherAccount }) {
  const [isRegister, setIsRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function switchMode() {
    setIsRegister(!isRegister);
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const fields = new FormData(event.currentTarget);
    const address = fields.get("email").trim();
    const password = fields.get("auth-password");
    if (isRegister && password !== fields.get("auth-confirm")) {
      setError("Passwords don’t match.");
      return;
    }
    setBusy(true);
    try {
      const authenticate = isRegister ? api.auth.register : api.auth.login;
      const account = await authenticate(address, password);
      onLoggedIn(account.token, account.email);
    } catch (err) {
      setError(err.message || "Unable to complete your request. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-shell" aria-labelledby="auth-heading">
        <div className="auth-intro">
          <div className="auth-brand"><Activity size={23} aria-hidden="true" /> TraceQuery</div>
          <p>Explore your data.<br />Ask in plain language.</p>
          <span>Upload CSV or Excel files and turn business questions into charts and reports.</span>
        </div>
        <div className="auth-panel">
          {onRetrySession ? (
            <>
              <h1 id="auth-heading">Connection interrupted</h1>
              <p className="auth-alert" role="alert">{CONNECTION_MESSAGE}</p>
              <button type="button" className="auth-submit" onClick={onRetrySession}>Retry connection</button>
              <button type="button" className="auth-switch-button" onClick={onUseAnotherAccount}>Use another account</button>
            </>
          ) : (
            <>
              <h1 id="auth-heading">{isRegister ? "Create an account" : "Sign in"}</h1>
              <p className="auth-description">{isRegister ? "Set up your analytics workspace." : "Use the email and password you registered with."}</p>
              <form onSubmit={submit} aria-busy={busy}>
                {error && <p className="auth-alert" role="alert">{error}</p>}
                <fieldset disabled={busy}>
                  <div className="auth-field">
                    <label htmlFor="auth-email">Email address</label>
                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      placeholder="you@example.com"
                      maxLength={254}
                      required
                    />
                  </div>
                  <PasswordField
                    key={isRegister ? "new" : "current"}
                    id="auth-password"
                    label="Password"

                    newPassword={isRegister}
                  />
                  {isRegister && (
                    <PasswordField
                      id="auth-confirm"
                      label="Confirm password"

                      newPassword
                    />
                  )}
                  <button type="submit" className="auth-submit">
                    {busy ? (isRegister ? "Creating account…" : "Signing in…") : (isRegister ? "Create account" : "Sign in")}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </fieldset>
              </form>
              {!isRegister && (
                <details className="auth-recovery">
                  <summary>Forgot your password?</summary>
                  <p>Contact the administrator of this TraceQuery installation for account recovery.</p>
                </details>
              )}
              <p className="auth-switch">
                {isRegister ? "Already have an account?" : "New to TraceQuery?"}{" "}
                <button type="button" className="auth-switch-button" disabled={busy} onClick={switchMode}>
                  {isRegister ? "Sign in" : "Create an account"}
                </button>
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
