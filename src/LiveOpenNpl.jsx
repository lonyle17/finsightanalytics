import { useEffect, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { api } from "./api.js";
import PageContainer from "./components/PageContainer.jsx";
import { formatMoney } from "./lib/format.js";
import { formatColumnLabel, formatSeverity } from "./lib/labels.js";

export default function LiveOpenNpl() {
  const [summary, setSummary] = useState(null);
  const [flagged, setFlagged] = useState([]);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    api.complianceNpl()
      .then(setSummary)
      .catch(() => setUnavailable(true));
    api.complianceFlagged(50)
      .then((response) => setFlagged(response.rows || []))
      .catch(() => {});
  }, []);

  if (unavailable) {
    return (
      <PageContainer className="py-8 lg:py-10">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center">
          <ShieldOff className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
          <h1 className="mt-4 font-heading text-2xl font-bold text-white">
            Compliance reporting is unavailable
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            This demo does not include the openNPL compliance service. The portfolio, credit risk,
            fraud, and ML views remain available.
          </p>
        </div>
      </PageContainer>
    );
  }

  if (!summary) {
    return (
      <PageContainer className="py-8 lg:py-10">
        <p className="text-sm text-slate-400" role="status">
          Loading compliance summary…
        </p>
      </PageContainer>
    );
  }

  const severity = summary.by_severity || [];
  const columns = flagged.length ? Object.keys(flagged[0]).slice(0, 8) : [];

  return (
    <PageContainer className="py-8 lg:py-10 space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-emerald-400" aria-hidden="true" />
        <div>
          <h1 className="font-heading text-2xl font-bold text-white">Compliance reporting</h1>
          <p className="text-sm text-slate-400">
            {summary.report} · EBA NPL template mapping.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total loans", summary.total_loans.toLocaleString()],
          ["NPL count", summary.npl_count.toLocaleString()],
          ["NPL ratio", summary.npl_ratio_pct.toFixed(2) + "%"],
          ["NPL exposure", formatMoney(summary.npl_exposure)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="font-heading text-2xl font-bold text-white">{value}</div>
            <div className="mt-1 text-xs text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="text-sm font-semibold text-slate-200">Severity breakdown</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          {severity.map((item) => (
            <div key={item.severity} className="rounded-lg border border-slate-700 bg-slate-800/60 p-4">
              <div className="text-sm font-semibold text-white">{formatSeverity(item.severity)}</div>
              <div className="mt-1 font-heading text-lg font-bold text-blue-400">
                {item.count.toLocaleString()}
              </div>
              <div className="text-xs text-slate-400">{formatMoney(item.exposure)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-200">Flagged loans</h2>
          <p className="text-xs text-slate-500">{flagged.length} row(s)</p>
        </div>
        {flagged.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            Per-loan detail is not included in this demo. The summary above is the committed
            compliance report.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead>
                <tr className="border-b border-slate-700 text-[11px] uppercase tracking-wider text-slate-500">
                  {columns.map((key) => (
                    <th key={key} className="whitespace-nowrap px-3 py-2 font-medium">
                      {formatColumnLabel(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {flagged.map((row, index) => (
                  <tr key={index} className="border-b border-slate-800 last:border-0">
                    {columns.map((key) => (
                      <td key={key} className="whitespace-nowrap px-3 py-2">
                        {row[key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PageContainer>
  );
}
