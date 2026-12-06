import { useState } from "react";
import PageContainer from "./components/PageContainer.jsx";
import ViewTabs from "./components/dashboard/ViewTabs.jsx";
import CollectionsView from "./dashboards/CollectionsView.jsx";
import FraudView from "./dashboards/FraudView.jsx";
import OverviewView from "./dashboards/OverviewView.jsx";
import RiskView from "./dashboards/RiskView.jsx";

const VIEWS = [
  {
    id: "portfolio",
    label: "Portfolio",
    question: "How large and healthy is the loan book?",
    component: OverviewView,
  },
  {
    id: "risk",
    label: "NPL & Delinquency",
    question: "Where is credit risk concentrated, and how severe is it?",
    component: RiskView,
  },
  {
    id: "fraud",
    label: "Fraud",
    question: "How much fraud are we catching, and what is at risk?",
    component: FraudView,
  },
  {
    id: "collections",
    label: "Collections",
    question: "Which accounts need collection action now?",
    component: CollectionsView,
  },
];

export default function DashboardPage() {
  const [activeView, setActiveView] = useState("portfolio");
  const current = VIEWS.find((view) => view.id === activeView) || VIEWS[0];
  const ActiveView = current.component;

  return (
    <PageContainer className="py-8 lg:py-10">
      <div className="border-b border-slate-800/80 pb-5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-blue-400">
          Analyst workspace
        </p>
        <div className="mt-2">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {current.label}
          </h1>
          <p className="mt-1 text-sm text-slate-400">{current.question}</p>
        </div>
      </div>

      <ViewTabs views={VIEWS} active={activeView} onChange={setActiveView} />

      <div
        id="dashboard-panel"
        role="tabpanel"
        aria-labelledby={`dashboard-tab-${activeView}`}
        className="mt-6"
      >
        <ActiveView />
      </div>
    </PageContainer>
  );
}
