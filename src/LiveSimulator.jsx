import { useState } from 'react';
import { User, UploadCloud, Loader2 } from 'lucide-react';
import { api } from './api.js';

const PROFILE_FIELDS = [
  ['credit_limit_max', 'Credit Limit (max)'],
  ['credit_limit_mean', 'Credit Limit (mean)'],
  ['balance_mean', 'Balance (mean)'],
  ['balance_max', 'Balance (max)'],
  ['utilization_mean', 'Utilization'],
  ['spend_total', 'Total Spend'],
  ['spend_pos_total', 'POS Spend'],
  ['spend_other_total', 'Other Spend'],
  ['cash_advance_total', 'Cash Advance (total)'],
  ['cash_advance_mean', 'Cash Advance (mean)'],
  ['n_drawings_total', '# Drawings (total)'],
  ['n_atm_drawings_total', '# ATM Drawings'],
  ['n_pos_drawings_total', '# POS Drawings'],
  ['payment_mean', 'Payment (mean)'],
  ['install_regularity_mean', 'Installment Regularity'],
  ['dpd_max', 'Max DPD'],
  ['ever_delinquent', 'Ever Delinquent (0/1)'],
  ['n_months', '# Months'],
];

const DEFAULTS = {
  credit_limit_max: 536842, credit_limit_mean: 488560, balance_mean: 314737, balance_max: 515606,
  utilization_mean: 0.65, spend_total: 826185, spend_pos_total: 146223, spend_other_total: 26142,
  cash_advance_total: 653740, cash_advance_mean: 37960, n_drawings_total: 51.44, n_atm_drawings_total: 30.56,
  n_pos_drawings_total: 20.67, payment_mean: 27992.65, install_regularity_mean: 14852.54, dpd_max: 0.74,
  ever_delinquent: 0, n_months: 25.19,
};

export default function LiveSimulator() {
  const [form, setForm] = useState(DEFAULTS);
  const [profileResult, setProfileResult] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [batchResult, setBatchResult] = useState(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState(null);

  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const runProfile = async () => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, parseFloat(v) || 0]),
      );
      setProfileResult(await api.predictProfile(payload));
    } catch (e) {
      setProfileError(e.message);
    } finally {
      setProfileLoading(false);
    }
  };

  const runBatch = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBatchLoading(true);
    setBatchError(null);
    try {
      setBatchResult(await api.predictBatch('fraud', file));
    } catch (err) {
      setBatchError(err.message);
    } finally {
      setBatchLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-6">
      <div>
        <h2 className="text-2xl font-heading font-bold text-white">ML Scoring Sandbox</h2>
        <p className="text-sm text-slate-400">Real predictions from the trained Random Forest models.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Customer profile (real-time) */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-300 mb-4">
            <User className="w-4 h-4 text-blue-400" /> Customer Profile
          </h3>
          <div className="grid grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
            {PROFILE_FIELDS.map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-400">{label}</span>
                <input
                  type="number"
                  step="any"
                  value={form[key]}
                  onChange={setField(key)}
                  className="bg-slate-800/60 border border-slate-700 rounded-md px-2 py-1.5 text-xs text-white"
                />
              </label>
            ))}
          </div>
          <button
            onClick={runProfile}
            disabled={profileLoading}
            className="mt-4 w-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-50"
          >
            {profileLoading ? 'Scoring…' : 'Predict Profile'}
          </button>
          {profileError && <p className="mt-2 text-xs text-red-400">{profileError}</p>}
          {profileResult && (
            <div className="mt-4 bg-slate-800/60 border border-slate-700 rounded-lg p-4">
              <div className="text-xs text-slate-400">Cluster {profileResult.cluster_id} · {Math.round(profileResult.confidence * 100)}% confidence</div>
              <div className="text-xl font-heading font-bold text-white mt-1">{profileResult.cluster_name}</div>
              {profileResult.cluster_description && (
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{profileResult.cluster_description}</p>
              )}
            </div>
          )}
        </div>

        {/* Fraud batch (file upload) */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-300 mb-4">
            <UploadCloud className="w-4 h-4 text-rose-400" /> Fraud Batch (CSV)
          </h3>
          <label className="block border-2 border-dashed border-slate-700 rounded-xl p-8 text-center cursor-pointer hover:border-slate-500">
            <UploadCloud className="w-8 h-8 text-slate-500 mx-auto" />
            <span className="block mt-2 text-xs text-slate-400">
              Upload a CSV with columns <code>amount,v1..v28</code>
            </span>
            <input type="file" accept=".csv" onChange={runBatch} className="hidden" />
          </label>
          {batchLoading && (
            <div className="mt-3 text-xs text-slate-400 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Scoring…
            </div>
          )}
          {batchError && <p className="mt-2 text-xs text-red-400">{batchError}</p>}
          {batchResult && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-slate-300">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700 text-left">
                    <th className="py-1 pr-3">#</th>
                    <th className="py-1 pr-3">Probability</th>
                    <th className="py-1">Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {batchResult.predictions.map((p, i) => (
                    <tr key={i} className="border-b border-slate-800">
                      <td className="py-1 pr-3">{i + 1}</td>
                      <td className="py-1 pr-3">{p.fraud_probability}</td>
                      <td className={p.verdict === 'fraud' ? 'text-rose-400' : 'text-emerald-400'}>{p.verdict}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
