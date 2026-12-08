import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import PageContainer from "./components/PageContainer.jsx";
import ViewTabs from "./components/dashboard/ViewTabs.jsx";
import ExportCsvDialog from "./components/export/ExportCsvDialog.jsx";
import CollectionsView from "./dashboards/CollectionsView.jsx";
import FraudView from "./dashboards/FraudView.jsx";
import OverviewView from "./dashboards/OverviewView.jsx";
import RiskView from "./dashboards/RiskView.jsx";
import { slugify } from "./lib/csv.js";
import { exportDashboardPdf, printDashboard } from "./lib/pdfExport.js";

const VIEWS = [
  {
    id: "portfolio",
    label: "Portfolio",
    dataset: "loans",
    question: "How large and healthy is the loan book?",
    component: OverviewView,
  },
  {
    id: "risk",
    label: "NPL & Delinquency",
    dataset: "loans",
    question: "Where is credit risk concentrated, and how severe is it?",
    component: RiskView,
  },
  {
    id: "fraud",
    label: "Fraud",
    dataset: "transactions",
    question: "How much fraud are we catching, and what is at risk?",
    component: FraudView,
  },
  {
    id: "collections",
    label: "Collections",
    dataset: "overdue_installments",
    question: "Which accounts need collection action now?",
    component: CollectionsView,
  },
];

export default function DashboardPage() {
  const [activeView, setActiveView] = useState("portfolio");
  const [exportOpen, setExportOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const exportRef = useRef(null);

  const current = VIEWS.find((view) => view.id === activeView) || VIEWS[0];
  const ActiveView = current.component;

  useEffect(() => {
    setExportOpen(false);
    setPdfError(null);
  }, [activeView]);

  async function handleExportPdf() {
    if (pdfBusy) return;
    const filename = `finsight-${slugify(current.label)}-${new Date().toISOString().slice(0, 10)}.pdf`;
    setPdfBusy(true);
    setPdfError(null);
    try {
      await exportDashboardPdf(exportRef.current, {
        filename,
        title: current.label,
      });
    } catch (error) {
      console.error(error);
      setPdfError("Direct PDF export failed. Opening the print dialog instead.");
      printDashboard(filename);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <PageContainer className="py-8 lg:py-10">
      <div ref={exportRef} className="dashboard-export-root">
        <div className="border-b border-slate-800/80 pb-5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-400">
            Analyst workspace
          </p>
          <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {current.label}
              </h1>
              <p className="mt-1 text-sm text-slate-400">{current.question}</p>
            </div>
            <div className="no-print flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={pdfBusy}
                aria-label="Export the current dashboard as a PDF"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-wait disabled:opacity-60"
              >
                {pdfBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileText className="h-4 w-4" aria-hidden="true" />
                )}
                {pdfBusy ? "Preparing PDF…" : "Export PDF"}
              </button>
            </div>
          </div>
          {pdfError ? (
            <p className="no-print mt-3 text-xs text-amber-400" role="status">
              {pdfError}
            </p>
          ) : null}
        </div>

        <div className="no-print">
          <ViewTabs views={VIEWS} active={activeView} onChange={setActiveView} />
        </div>

        <div
          id="dashboard-panel"
          role="tabpanel"
          aria-labelledby={`dashboard-tab-${activeView}`}
          className="mt-6"
        >
          <ActiveView />
        </div>
      </div>

      {exportOpen ? (
        <ExportCsvDialog
          dataset={current.dataset}
          viewLabel={current.label}
          onClose={() => setExportOpen(false)}
        />
      ) : null}
    </PageContainer>
  );
}
