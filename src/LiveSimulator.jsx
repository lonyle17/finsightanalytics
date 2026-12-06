import { useState } from "react";
import { Loader2, UploadCloud, User } from "lucide-react";
import { api } from "./api.js";
import PageContainer from "./components/PageContainer.jsx";
import { formatPercent } from "./lib/format.js";
import { formatVerdict } from "./lib/labels.js";

const PROFILE_FIELDS = [
  ["credit_limit_max", "Credit Limit (max)"],
  ["credit_limit_mean", "Credit Limit (mean)"],
  ["balance_mean", "Balance (mean)"],
  ["balance_max", "Balance (max)"],
  ["utilization_mean", "Utilization"],
  ["spend_total", "Total Spend"],
  ["spend_pos_total", "POS Spend"],
  ["spend_other_total", "Other Spend"],
  ["cash_advance_total", "Cash Advance (total)"],
  ["cash_advance_mean", "Cash Advance (mean)"],
  ["n_drawings_total", "# Drawings (total)"],
  ["n_atm_drawings_total", "# ATM Drawings"],
  ["n_pos_drawings_total", "# POS Drawings"],
  ["payment_mean", "Payment (mean)"],
  ["install_regularity_mean", "Installment Regularity"],
  ["dpd_max", "Max DPD"],
  ["ever_delinquent", "Ever Delinquent (0/1)"],
  ["n_months", "# Months"],
];

const DEFAULTS = {
  credit_limit_max: 536842,
  credit_limit_mean: 488560,
  balance_mean: 314737,
  balance_max: 515606,
  utilization_mean: 0.65,
  spend_total: 826185,
  spend_pos_total: 146223,
  spend_other_total: 26142,
  cash_advance_total: 653740,
  cash_advance_mean: 37960,
  n_drawings_total: 51.44,
  n_atm_drawings_total: 30.56,
  n_pos_drawings_total: 20.67,
  payment_mean: 27992.65,
  install_regularity_mean: 14852.54,
  dpd_max: 0.74,
  ever_delinquent: 0,
  n_months: 25.19,
};

export default function LiveSimulator() {
  const [form, setForm] = useState(DEFAULTS);
  const [profileResult, setProfileResult] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [batchResult, setBatchResult] = useState(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState(null);

  const setField = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const runProfile = async () => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [key, parseFloat(value) || 0]),
      );
      setProfileResult(await api.predictProfile(payload));
    } catch (error) {
      console.error(error);
      setProfileError("Prediction service is unavailable. Please try again.");
    } finally {
      setProfileLoading(false);
    }
  };

  const runBatch = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBatchLoading(true);
    setBatchError(null);
    try {
      setBatchResult(await api.predictBatch("fraud", file));
    } catch (error) {
      console.error(error);
      setBatchError("Batch scoring is unavailable. Please try again.");
    } finally {
      setBatchLoading(false);
    }
  };

  return (
    <PageContainer className="py-8 lg:py-10">
      <div className="max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-widest text-blue-400">Risk scoring</p>
        <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl">
          ML Sandbox
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Score a customer profile or upload a transaction batch using the deployed risk models.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <User className="h-4 w-4 text-blue-400" aria-hidden="true" /> Customer profile
          </h2>
          <div className="mt-4 grid max-h-[400px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
            {PROFILE_FIELDS.map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-400">{label}</span>
                <input
                  type="number"
                  step="any"
                  value={form[key]}
                  onChange={setField(key)}
                  className="rounded-md border border-slate-700 bg-slate-800/60 px-2 py-1.5 text-xs text-white outline-none transition focus:border-blue-500"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={runProfile}
            disabled={profileLoading}
            className="mt-4 w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            {profileLoading ? "Scoring…" : "Predict profile"}
          </button>
          {profileError ? (
            <p role="alert" className="mt-2 text-xs text-rose-400">
              {profileError}
            </p>
          ) : null}
          {profileResult ? (
            <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800/60 p-4">
              <div className="text-xs text-slate-400">
                Cluster {profileResult.cluster_id} · {formatPercent(profileResult.confidence)} confidence
              </div>
              <div className="mt-1 font-heading text-xl font-bold text-white">
                {profileResult.cluster_name}
              </div>
              {profileResult.cluster_description ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {profileResult.cluster_description}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <UploadCloud className="h-4 w-4 text-rose-400" aria-hidden="true" /> Fraud batch (CSV)
          </h2>
          <label className="mt-4 block cursor-pointer rounded-xl border-2 border-dashed border-slate-700 p-8 text-center transition hover:border-slate-500">
            <UploadCloud className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
            <span className="mt-2 block text-xs text-slate-400">
              Upload a CSV with columns <code className="text-slate-300">amount,v1..v28</code>
            </span>
            <input type="file" accept=".csv" onChange={runBatch} className="hidden" />
          </label>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            The first row must be a header. Each row is scored independently against the fraud
            model.
          </p>
          {batchLoading ? (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Scoring…
            </div>
          ) : null}
          {batchError ? (
            <p role="alert" className="mt-2 text-xs text-rose-400">
              {batchError}
            </p>
          ) : null}
          {batchResult ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-slate-700 text-left text-slate-400">
                    <th className="py-1 pr-3 font-medium">#</th>
                    <th className="py-1 pr-3 font-medium">Probability</th>
                    <th className="py-1 font-medium">Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {batchResult.predictions.map((prediction, index) => (
                    <tr key={index} className="border-b border-slate-800 last:border-0">
                      <td className="py-1.5 pr-3">{index + 1}</td>
                      <td className="py-1.5 pr-3">{formatPercent(prediction.fraud_probability, 2)}</td>
                      <td
                        className={`py-1.5 ${
                          prediction.verdict === "fraud" ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {formatVerdict(prediction.verdict)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>
    </PageContainer>
  );
}
