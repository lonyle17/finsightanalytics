import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";

const TEAM = [
  ["ADA, Adrian", "Project Architect"],
  ["LOMINOQUE, Marga", "UI/UX Designer"],
  ["VILLENA, Jerel", "Business Strategist"],
  ["MATA, Bienn", "Web Developer"],
  ["COPIA, Naijel", "Data Analyst"],
];

export default function AboutDemoModal({ onClose }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-demo-title"
        className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-700/80 bg-[#0f172a] p-6 shadow-2xl sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close about this demo"
          className="absolute right-4 top-4 rounded-full p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <span className="inline-flex rounded-full border border-blue-800/60 bg-blue-950/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-blue-400">
          About this demo
        </span>
        <h2 id="about-demo-title" className="mt-3 font-heading text-2xl font-black text-white">
          FinSight Analytics
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          This is a demonstration experience. Portfolio and transaction data are synthetic, and
          model scores are illustrative rather than production decisions.
        </p>

        <div className="mt-6 space-y-4 text-sm text-slate-300">
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="font-heading text-sm font-bold text-white">Data & methodology</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Built on a 26-table analytical schema from the Home Credit Default Risk, LendingClub,
              and ULB Credit Card Fraud datasets. The dashboard reads aggregate queries; the ML
              endpoints load committed model artifacts.
            </p>
            <a
              href="https://github.com/ja-ada05/fintech_sample/tree/main/sql_schema"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              View schema on GitHub <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-heading text-sm font-bold text-white">Team</h3>
              <p className="text-[11px] text-slate-500">
                UST 3DSA-1 · DSA4157 Business Intelligence
              </p>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TEAM.map(([name, role]) => (
                <div key={name} className="rounded-lg bg-slate-800/50 px-3 py-2">
                  <p className="text-xs font-semibold text-slate-200">{name}</p>
                  <p className="text-[11px] text-slate-500">{role}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="font-heading text-sm font-bold text-white">Stack</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              React with Vite and Tailwind CSS, FastAPI, MySQL 8, scikit-learn model artifacts,
              and an openNPL compliance bridge.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
