import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from './api.js';

const fmtMoney = (v) => '$' + Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

export default function LiveOpenNpl() {
  const [summary, setSummary] = useState(null);
  const [flagged, setFlagged] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [s, f] = await Promise.all([api.complianceNpl(), api.complianceFlagged(50)]);
        setSummary(s);
        setFlagged(f.rows || []);
      } catch (e) {
        setError(e.message);
      }
    })();
  }, []);

  if (error) return <div className="p-8 text-red-400">Failed to load NPL report: {error}</div>;
  if (!summary) return <div className="p-8 text-slate-400">Loading NPL compliance…</div>;

  const sev = summary.by_severity || [];
  const columns = flagged.length ? Object.keys(flagged[0]).slice(0, 8) : [];

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-7 h-7 text-emerald-400" />
        <div>
          <h2 className="text-2xl font-heading font-bold text-white">openNPL Regulatory Bridge</h2>
          <p className="text-sm text-slate-400">{summary.report} · EBA NPL template mapping.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Total Loans', summary.total_loans.toLocaleString()],
          ['NPL Count', summary.npl_count.toLocaleString()],
          ['NPL Ratio', summary.npl_ratio_pct.toFixed(2) + '%'],
          ['NPL Exposure', fmtMoney(summary.npl_exposure)],
        ].map(([label, value]) => (
          <div key={label} className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
            <div className="text-2xl font-heading font-bold text-white">{value}</div>
            <div className="text-xs text-slate-400 mt-1">{label}</div>
          </div>
        ))}
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">Severity Breakdown</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {sev.map((s) => (
            <div key={s.severity} className="bg-slate-800/60 border border-slate-700 rounded-lg p-4">
              <div className="text-sm font-semibold text-white capitalize">{s.severity}</div>
              <div className="text-lg font-heading font-bold text-blue-400">{s.count.toLocaleString()}</div>
              <div className="text-xs text-slate-400">{fmtMoney(s.exposure)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">Flagged Loans (first {flagged.length})</h3>
        {flagged.length === 0 ? (
          <p className="text-xs text-slate-400">No flagged loans loaded.</p>
        ) : (
          <table className="w-full text-xs text-slate-300">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700 text-left">
                {columns.map((k) => <th key={k} className="py-1 pr-3">{k}</th>)}
              </tr>
            </thead>
            <tbody>
              {flagged.map((row, i) => (
                <tr key={i} className="border-b border-slate-800">
                  {columns.map((k) => <td key={k} className="py-1 pr-3">{row[k]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
