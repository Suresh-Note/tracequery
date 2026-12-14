import { useState, useEffect, useCallback } from "react";
import { api, getToken, setToken } from "../api";

// "checking" | "login" | "authenticated" | "unavailable"
export function useAuth() {
  const [status, setStatus] = useState("checking");
  const [email, setEmail] = useState(null);
  const [sessionAttempt, setSessionAttempt] = useState(0);

  const retrySession = useCallback(() => {
    setStatus("checking");
    setSessionAttempt((previous) => previous + 1);
  }, []);

  const logout = useCallback(() => {
    if (getToken()) api.auth.logout().catch(() => {});
    setToken(null);
    setEmail(null);
    setStatus("login");
  }, []);

  const onLoggedIn = useCallback((token, userEmail) => {
    setToken(token);
    setEmail(userEmail);
    setStatus("authenticated");
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      if (getToken()) {
        try {
          const me = await api.auth.me();
          if (!cancelled) {
            setEmail(me.email);
            setStatus("authenticated");
          }
          return;
        } catch (error) {
          if (!cancelled && error.status !== 401) {
            setStatus("unavailable");
            return;
          }
        }
      }
      if (!cancelled) setStatus("login");
    }
    check();

    // A 401 from any API call (expired/invalid token) drops straight to login.
    const onUnauthorized = () => logout();
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener("auth:unauthorized", onUnauthorized);
    };
  }, [logout, sessionAttempt]);

  return { status, email, onLoggedIn, logout, retrySession };
}
