import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, LineChart, Line,
} from 'recharts';
import { TrendingUp, Wallet, AlertTriangle, ShieldAlert } from 'lucide-react';
import { api } from './api.js';

const fmtMoney = (v) => '$' + Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
const fmtPct = (v) => (Number(v || 0) * 100).toFixed(2) + '%';

export default function LiveDashboard() {
  const [kpis, setKpis] = useState(null);
  const [purpose, setPurpose] = useState([]);
  const [monthly, setMonthly] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [k, p, m] = await Promise.all([
          api.kpis(),
          api.purposeBreakdown(),
          api.monthlyTransactions(),
        ]);
        setKpis(k);
        setPurpose((p.rows || []).map((r) => ({ ...r, principal: Number(r.principal) })));
        setMonthly((m.rows || []).map((r) => ({ ...r, month: String(r.month).slice(0, 7) })));
      } catch (e) {
        setError(e.message);
      }
    })();
  }, []);

  if (error) return <div className="p-8 text-red-400">Failed to load dashboard: {error}</div>;
  if (!kpis) return <div className="p-8 text-slate-400">Loading live dashboard…</div>;

  const cards = [
    { label: 'Total Loans', value: kpis.total_loans.toLocaleString(), icon: Wallet, color: 'text-blue-400' },
    { label: 'Total Exposure', value: fmtMoney(kpis.total_exposure), icon: TrendingUp, color: 'text-emerald-400' },
    { label: 'NPL Rate', value: fmtPct(kpis.npl_rate), icon: AlertTriangle, color: 'text-amber-400' },
    { label: 'Fraud Rate', value: fmtPct(kpis.fraud_rate), icon: ShieldAlert, color: 'text-rose-400' },
  ];

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-6">
      <div>
        <h2 className="text-2xl font-heading font-bold text-white">Live Portfolio Dashboard</h2>
        <p className="text-sm text-slate-400">
          {kpis.data_mode === 'synthetic' ? 'Showing synthetic sample data from MySQL.' : 'Sourced from MySQL.'}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
            <c.icon className={`w-5 h-5 ${c.color}`} />
            <div className="mt-3 text-2xl font-heading font-bold text-white">{c.value}</div>
            <div className="text-xs text-slate-400 mt-1">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Outstanding Principal by Loan Purpose</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={purpose}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="purpose" tick={{ fill: '#94a3b8', fontSize: 11 }} angle={-30} textAnchor="end" height={60} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #1e293b' }} />
              <Bar dataKey="principal" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Monthly Transactions</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #1e293b' }} />
              <Legend />
              <Line type="monotone" dataKey="txn_count" name="Transactions" stroke="#3b82f6" dot={false} />
              <Line type="monotone" dataKey="fraud_count" name="Fraud" stroke="#f43f5e" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
