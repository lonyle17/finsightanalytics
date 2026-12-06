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
import {
  AlertTriangle,
  Percent,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { api } from "../api.js";
import useApi from "../lib/useApi.js";
import { formatCompactMoney, formatMoney, formatNumber, formatPercent } from "../lib/format.js";
import { formatPurpose } from "../lib/labels.js";
import ChartCard from "../components/dashboard/ChartCard.jsx";
import KpiCard from "../components/dashboard/KpiCard.jsx";
import { ErrorState, EmptyState, LoadingState } from "../components/dashboard/StateBlock.jsx";
import {
  AXIS_TICK,
  CHART_COLORS,
  GRID_STROKE,
  TOOLTIP_STYLE,
} from "../components/dashboard/chartTheme.js";

function preparePurposes(rows) {
  const sorted = (rows || [])
    .map((row) => ({
      ...row,
      label: formatPurpose(row.purpose),
      principal: Number(row.principal) || 0,
    }))
    .sort((left, right) => right.principal - left.principal);

  if (sorted.length <= 8) return sorted;

  const top = sorted.slice(0, 7);
  const other = sorted.slice(7).reduce((sum, row) => sum + row.principal, 0);
  return [...top, { label: "Other", purpose: "other", principal: other }];
}

export default function OverviewView() {
  const { data, loading, error, retry } = useApi(async () => {
    const [kpis, purpose, monthly] = await Promise.all([
      api.kpis(),
      api.purposeBreakdown(),
      api.monthlyTransactions(),
    ]);
    return {
      kpis,
      purposes: preparePurposes(purpose.rows),
      monthly: (monthly.rows || []).map((row) => ({
        ...row,
        month: String(row.month).slice(0, 7),
        txn_count: Number(row.txn_count) || 0,
        fraud_count: Number(row.fraud_count) || 0,
      })),
    };
  });

  if (loading) return <LoadingState label="Loading portfolio overview" />;
  if (error) return <ErrorState error={error} onRetry={retry} label="Portfolio overview is unavailable." />;

  const { kpis, purposes, monthly } = data;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total loans" value={formatNumber(kpis.total_loans)} icon={Wallet} />
        <KpiCard
          label="Total exposure"
          value={formatMoney(kpis.total_exposure)}
          icon={TrendingUp}
          tone="emerald"
        />
        <KpiCard
          label="NPL rate"
          value={formatPercent(kpis.npl_rate)}
          hint="31+ days past due"
          icon={AlertTriangle}
          tone="amber"
        />
        <KpiCard
          label="Avg. interest rate"
          value={formatPercent(kpis.avg_interest_rate)}
          icon={Percent}
          tone="slate"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Exposure by loan purpose"
          subtitle="Outstanding principal, grouped by purpose."
        >
          <div className="h-[300px]">
            {purposes.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={purposes} layout="vertical" margin={{ top: 4, right: 24, left: 4, bottom: 4 }}>
                  <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
                  <XAxis
                    type="number"
                    tick={AXIS_TICK}
                    tickFormatter={formatCompactMoney}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={140}
                    tick={{ ...AXIS_TICK, fill: "#cbd5e1" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [formatMoney(value), "Principal"]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Bar dataKey="principal" fill={CHART_COLORS.blue} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState label="No loan purpose data yet." />
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Monthly transaction volume"
          subtitle="Transactions and confirmed fraud cases, on separate scales."
        >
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
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    formatter={(value, name) => [formatNumber(value), name]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    yAxisId="left"
                    dataKey="txn_count"
                    name="Transactions"
                    fill={CHART_COLORS.blue}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="fraud_count"
                    name="Fraud cases"
                    stroke={CHART_COLORS.rose}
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
      </div>
    </div>
  );
}
