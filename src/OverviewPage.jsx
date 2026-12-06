import { ArrowRight, ShieldAlert, ShieldCheck, Wallet } from "lucide-react";
import PageContainer from "./components/PageContainer.jsx";

const CAPABILITIES = [
  {
    icon: Wallet,
    title: "Portfolio oversight",
    description: "Monitor exposure, delinquency, and NPL trends across the loan book.",
    tone: "text-blue-400 bg-blue-500/10",
  },
  {
    icon: ShieldAlert,
    title: "Predictive risk",
    description: "Score applications in real time and screen transaction batches for fraud.",
    tone: "text-rose-400 bg-rose-500/10",
  },
  {
    icon: ShieldCheck,
    title: "Regulatory reporting",
    description: "Turn non-performing exposures into audit-ready EBA NPL reports.",
    tone: "text-emerald-400 bg-emerald-500/10",
  },
];

export default function OverviewPage({ onNavigate }) {
  return (
    <PageContainer className="py-12 lg:py-20">
      <section className="relative overflow-hidden rounded-3xl border border-blue-900/40 bg-gradient-to-br from-[#0c1326] via-[#101b38] to-[#0a1020] px-6 py-12 shadow-2xl sm:px-10 lg:px-14 lg:py-16">
        <div className="relative z-10 max-w-4xl">
          <span className="inline-flex items-center rounded-full border border-blue-800/60 bg-blue-950/80 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-blue-400">
            Credit portfolio intelligence
          </span>
          <h1 className="mt-5 max-w-3xl font-heading text-4xl font-black leading-tight tracking-tight text-white sm:text-5xl">
            See credit risk before it becomes a loss.
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            FinSight brings portfolio health, delinquency, fraud, and regulatory reporting into
            one workspace for credit, risk, and compliance teams.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
            >
              Explore dashboard <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("simulator")}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              Try ML Sandbox
            </button>
          </div>
        </div>
      </section>

      <section className="mt-16 lg:mt-24">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-400">
            What FinSight does
          </p>
          <h2 className="mt-3 font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl">
            One workspace for the questions that matter.
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {CAPABILITIES.map(({ icon: Icon, title, description, tone }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 transition hover:border-slate-700"
            >
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-heading text-base font-bold text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 rounded-2xl border border-slate-800 bg-slate-900/40 p-6 sm:p-8 lg:mt-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-white">Start with the portfolio.</h2>
            <p className="mt-1 text-sm text-slate-400">
              Explore exposure, credit risk, fraud, and collections in one dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-600/15 px-4 py-2.5 text-sm font-semibold text-blue-200 transition hover:bg-blue-600/25"
          >
            Open dashboard <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </PageContainer>
  );
}
