import { useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen, Activity, LayoutDashboard, Database, MessageSquare, FolderOpen, Sun, Moon, LogOut } from "lucide-react";

const sections = [
  ["home", "Overview", LayoutDashboard],
  ["ingestion", "Import data", Database],
  ["chart", "Ask a question", MessageSquare],
  ["history", "Saved reports", FolderOpen],
  ["quality", "Analyst quality", Activity],
];

const DEFAULT_WIDTH = 228;
const MIN_WIDTH = 208;
const MAX_WIDTH = 360;
const WIDTH_KEY = "tracequery-sidebar-width";
const clampWidth = value => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));

export default function NavSidebar({ activeTab, setActiveTab, darkMode, setDarkMode, email, onLogout }) {
  const [compact, setCompact] = useState(false);
  const [width, setWidth] = useState(() => clampWidth(Number(localStorage.getItem(WIDTH_KEY)) || DEFAULT_WIDTH));
  const drag = useRef(null);

  function resize(value) {
    const next = clampWidth(value);
    setWidth(next);
    localStorage.setItem(WIDTH_KEY, String(next));
  }

  function adjustWithKeys(event) {
    const sizes = { ArrowLeft: width - 12, ArrowRight: width + 12, Home: MIN_WIDTH, End: MAX_WIDTH };
    if (!Object.hasOwn(sizes, event.key)) return;
    event.preventDefault();
    resize(sizes[event.key]);
  }

  return (
    <aside id="workspace-sidebar" className={"workspace-nav" + (compact ? " compact-nav" : "")}
      style={{ "--sidebar-width": `${width}px` }}>
      <div className="nav-title">
      <button className="workspace-brand" onClick={() => setActiveTab("home")} aria-label="TraceQuery overview">
        <span><Activity size={20} /></span> <b>TraceQuery</b>
      </button>
      <button className="rail-toggle" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!compact} onClick={() => setCompact(!compact)}>{compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button></div>
      <nav aria-label="Workspace" className="workspace-links">
        {sections.map(([id, label, Icon]) => (
          <button key={id} aria-label={label} title={label} aria-current={id === activeTab ? "page" : undefined} onClick={() => setActiveTab(id)}>
            <Icon size={18} aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </nav>
      <select className="workspace-jump" aria-label="Workspace page" value={activeTab} onChange={e => setActiveTab(e.target.value)}>
        {sections.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <div className="workspace-account">
        <span className="account-address" title={email}>{email}</span>
        <button title={darkMode ? "Light theme" : "Dark theme"} aria-label={darkMode ? "Light theme" : "Dark theme"} onClick={() => setDarkMode(!darkMode)}>
          {darkMode ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button title="Sign out" aria-label="Sign out" onClick={onLogout}><LogOut size={18} /></button>
      </div>
      {!compact && <div className="sidebar-resizer" role="separator" tabIndex={0}
        aria-label="Sidebar width" aria-controls="workspace-sidebar" aria-orientation="vertical"
        aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} aria-valuenow={width}
        title="Drag to resize the sidebar. Double-click to reset."
        onKeyDown={adjustWithKeys} onDoubleClick={() => resize(DEFAULT_WIDTH)}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width };
        }}
        onPointerMove={event => {
          if (drag.current && event.isPrimary) {
            setWidth(clampWidth(drag.current.width + event.clientX - drag.current.x));
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          resize(width);
        }}
      />}
    </aside>
  );
}
