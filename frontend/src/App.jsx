import { useState, useEffect, lazy, Suspense } from "react";
import NavSidebar from "./components/NavSidebar";
import DatasetQuery from "./components/DatasetQuery";
import LoginPage from "./pages/LoginPage";
import ErrorBoundary from "./components/ErrorBoundary";
import { useDatasets } from "./hooks/useDatasets";
import { useAuth } from "./hooks/useAuth";
import WorkspacePage from "./pages/WorkspacePage";
import "./App.css";
import "./workspace.css";
import "./conversation.css";

const DataIngestionPage = lazy(() => import("./pages/DataIngestionPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));

const QualityPage = lazy(() => import("./pages/QualityPage"));
const paths = { home: "/", ingestion: "/import", chart: "/ask", history: "/history", quality: "/quality" };
const currentTab = () => Object.keys(paths).find(key => paths[key] === window.location.pathname) || "home";

function PageLoader() {
  return (
    <div className="page-loader">
      <div className="page-loader-inner">
        <div className="spinner" />
        <p className="page-loader-text">Loading...</p>
      </div>
    </div>
  );
}

function AuthenticatedApp({ email, onLogout }) {
  const [darkMode, setDarkMode] = useState(() => (localStorage.getItem("qp-theme") || (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark");
  const [activeTab, setActiveTab] = useState(currentTab);

  const [dataset, setDataset] = useState("");
  function navigate(tab, name = "") {
    if (window.location.pathname !== paths[tab]) window.history.pushState(null, "", paths[tab]);
    setDataset(name); setActiveTab(tab);
  }
  function ask(name) { navigate("chart", name); }
  useEffect(() => {
    function restore() { setDataset(""); setActiveTab(currentTab()); }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const { tables, error, loading, refresh } = useDatasets();

  useEffect(() => {
    localStorage.setItem("qp-theme", darkMode ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  return (
    <div className="app-shell">
      <NavSidebar
        activeTab={activeTab}
        setActiveTab={navigate}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        email={email}
        onLogout={onLogout}
      />

      <div className="main-col page-fade" key={activeTab}>
        <ErrorBoundary key={activeTab}>
          <Suspense fallback={<PageLoader />}>
            {activeTab === "home" && <WorkspacePage tables={tables} loading={loading} error={error} refresh={refresh} navigate={navigate} ask={ask} />}
            {activeTab === "ingestion" && <DataIngestionPage tables={tables} onIngested={refresh} onExplore={ask} />}
            {activeTab === "chart" && <DatasetQuery tables={tables} initialName={dataset} loading={loading} errorLoading={error} refresh={refresh} />}
            {activeTab === "quality" && <QualityPage />}
            {activeTab === "history" && <HistoryPage />}
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  );
}

export default function App() {

  const { status, email, onLoggedIn, logout, retrySession } = useAuth();

  if (status === "checking") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--bg)" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (status === "login") {
    return <LoginPage onLoggedIn={onLoggedIn} />;
  }

  if (status === "unavailable") {
    return <LoginPage onLoggedIn={onLoggedIn} onRetrySession={retrySession} onUseAnotherAccount={logout} />;
  }

  return <AuthenticatedApp email={email} onLogout={logout} />;
}
