import { useState } from "react";
import {
  Building2,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Sliders,
  X,
} from "lucide-react";
import AboutDemoModal from "./AboutDemoModal.jsx";
import DashboardPage from "./DashboardPage.jsx";
import LiveOpenNpl from "./LiveOpenNpl.jsx";
import LiveSimulator from "./LiveSimulator.jsx";
import OverviewPage from "./OverviewPage.jsx";
import PageContainer from "./components/PageContainer.jsx";

const TABS = [
  { id: "overview", label: "Overview", icon: Building2 },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "simulator", label: "ML Sandbox", icon: Sliders },
  { id: "compliance", label: "Compliance", icon: ShieldCheck },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  function selectTab(id) {
    setActiveTab(id);
    setMenuOpen(false);
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#070b14] text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b101e]/95 backdrop-blur-md">
        <PageContainer className="flex h-16 items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => selectTab("overview")}
            className="flex min-w-0 items-center gap-3 text-left"
            aria-label="FinSight Analytics home"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 font-heading text-base font-black text-white shadow-lg shadow-blue-500/25">
              FS
            </span>
            <span className="min-w-0">
              <span className="block truncate font-heading text-base font-extrabold tracking-tight text-white">
                FinSight Analytics
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-400">
                Loan &amp; credit portfolio intelligence
              </span>
            </span>
          </button>

          <nav aria-label="Primary" className="hidden items-center gap-1 rounded-xl border border-slate-800/80 bg-[#10172a] p-1.5 lg:flex">
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  aria-current={selected ? "page" : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-300 transition hover:text-white lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </PageContainer>

        {menuOpen ? (
          <div id="mobile-navigation" className="border-t border-slate-800/80 lg:hidden">
            <PageContainer className="flex flex-col gap-1 py-3">
              {TABS.map(({ id, label, icon: Icon }) => {
                const selected = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTab(id)}
                    aria-current={selected ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition ${
                      selected
                        ? "bg-blue-600/20 text-blue-200"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </PageContainer>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        {activeTab === "overview" ? <OverviewPage onNavigate={selectTab} /> : null}
        {activeTab === "dashboard" ? <DashboardPage /> : null}
        {activeTab === "simulator" ? <LiveSimulator /> : null}
        {activeTab === "compliance" ? <LiveOpenNpl /> : null}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#070b14]">
        <PageContainer className="flex flex-col gap-3 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 FinSight Analytics · Demo data</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowAbout(true)}
              className="font-medium text-slate-400 transition hover:text-slate-200"
            >
              About this demo
            </button>
            <a
              href="https://github.com/ja-ada05/fintech_sample"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-slate-400 transition hover:text-slate-200"
            >
              GitHub
            </a>
          </div>
        </PageContainer>
      </footer>

      {showAbout ? <AboutDemoModal onClose={() => setShowAbout(false)} /> : null}
    </div>
  );
}
