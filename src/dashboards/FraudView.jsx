import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, BadgeDollarSign, Percent, ShieldAlert } from "lucide-react";
import { api } from "../api.js";
import useApi from "../lib/useApi.js";
import {
  formatCompactMoney,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
} from "../lib/format.js";
import { formatFraudStatus } from "../lib/labels.js";
import ChartCard from "../components/dashboard/ChartCard.jsx";
import DataTable from "../components/dashboard/DataTable.jsx";
import KpiCard from "../components/dashboard/KpiCard.jsx";
import { ErrorState, EmptyState, LoadingState } from "../components/dashboard/StateBlock.jsx";
import {
  AXIS_TICK,
  CHART_COLORS,
  GRID_STROKE,
  TOOLTIP_STYLE,
} from "../components/dashboard/chartTheme.js";

const RECENT_COLUMNS = [
  { key: "transaction_id", label: "Transaction ID" },
  { key: "occurred_at", label: "Occurred", render: (row) => formatDateTime(row.occurred_at) },
  { key: "amount", label: "Amount", render: (row) => formatMoney(row.amount) },
  { key: "risk_score", label: "Risk score", render: (row) => formatPercent(row.risk_score) },
  {
    key: "status",
    label: "Status",
    render: (row) => (
      <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[11px] font-medium text-slate-300">
        {formatFraudStatus(row.status)}
      </span>
    ),
  },
];

export default function FraudView() {
  const { data, loading, error, retry } = useApi(() => api.fraud());

  if (loading) return <LoadingState label="Loading fraud operations" />;
  if (error) return <ErrorState error={error} onRetry={retry} label="Fraud operations is unavailable." />;

  const { kpis, monthly, by_status: byStatus, recent } = data;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Transactions"
          value={formatNumber(kpis.total_transactions)}
          icon={Activity}
          tone="blue"
        />
        <KpiCard
          label="Fraud cases"
          value={formatNumber(kpis.fraud_count)}
          icon={ShieldAlert}
          tone="rose"
        />
        <KpiCard
          label="Fraud rate"
          value={formatPercent(kpis.fraud_rate)}
          icon={Percent}
          tone="amber"
        />
        <KpiCard
          label="Fraud amount"
          value={formatMoney(kpis.fraud_amount)}
          icon={BadgeDollarSign}
          tone="rose"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Monthly fraud trend" subtitle="Confirmed fraud cases and their value.">
          <div className="h-[300px]">
            {monthly.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthly} margin={{ top: 4, right: 8, left: -12, bottom: 4 }}>
                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="month" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis
                    yAxisId="left"
                    tick={AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={AXIS_TICK}
                    tickFormatter={formatCompactMoney}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      name === "Fraud amount" ? formatMoney(value) : formatNumber(value),
                      name,
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    yAxisId="left"
                    dataKey="fraud_count"
                    name="Fraud cases"
                    fill={CHART_COLORS.rose}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="fraud_amount"
                    name="Fraud amount"
                    stroke={CHART_COLORS.amber}
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState label="No transaction history yet." />
            )}
          </div>
        </ChartCard>

        <ChartCard title="Case status" subtitle="Fraud cases by review outcome.">
          <div className="h-[300px]">
            {byStatus.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={byStatus.map((row) => ({ ...row, label: formatFraudStatus(row.status) }))}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
                >
                  <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
                  <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={120}
                    tick={{ ...AXIS_TICK, fill: "#cbd5e1" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value, _name, item) => [
                      `${formatNumber(value)} case(s) · ${formatMoney(item?.payload?.amount)}`,
                      "Cases",
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Bar dataKey="cases" fill={CHART_COLORS.blue} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState label="No fraud cases yet." />
            )}
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Recent high-risk transactions" subtitle="Transactions scored at or above the 0.50 threshold.">
        <DataTable
          columns={RECENT_COLUMNS}
          rows={recent}
          rowKey={(row) => row.transaction_id}
          emptyLabel="No high-risk transactions in this dataset."
        />
      </ChartCard>
    </div>
  );
}
