import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BadgeDollarSign, Clock3, Landmark } from "lucide-react";
import { api } from "../api.js";
import useApi from "../lib/useApi.js";
import { formatCompactMoney, formatDate, formatMoney, formatNumber, formatPercent } from "../lib/format.js";
import { formatLoanStatus } from "../lib/labels.js";
import ChartCard from "../components/dashboard/ChartCard.jsx";
import DataTable from "../components/dashboard/DataTable.jsx";
import KpiCard from "../components/dashboard/KpiCard.jsx";
import { ErrorState, LoadingState } from "../components/dashboard/StateBlock.jsx";
import {
  AXIS_TICK,
  CHART_COLORS,
  GRID_STROKE,
  TOOLTIP_STYLE,
} from "../components/dashboard/chartTheme.js";

const OVERDUE_COLUMNS = [
  { key: "loan_id", label: "Loan ID" },
  { key: "borrower_id", label: "Borrower ID" },
  {
    key: "status",
    label: "Status",
    render: (row) => (
      <span className="rounded-full border border-amber-800/50 bg-amber-950/40 px-2 py-0.5 text-[11px] font-medium text-amber-300">
        {formatLoanStatus(row.status)}
      </span>
    ),
  },
  { key: "outstanding", label: "Outstanding", render: (row) => formatMoney(row.outstanding) },
  { key: "days_past_due", label: "Days past due", render: (row) => formatNumber(row.days_past_due) },
];

export default function CollectionsView() {
  const { data, loading, error, retry } = useApi(() => api.collections());

  if (loading) return <LoadingState label="Loading collections" />;
  if (error) return <ErrorState error={error} onRetry={retry} label="Collections is unavailable." />;

  const { kpis, aging, top_overdue: topOverdue, as_of: asOf } = data;

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">As of {formatDate(asOf)}</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Overdue accounts"
          value={formatNumber(kpis.overdue_accounts)}
          icon={AlertTriangle}
          tone="amber"
        />
        <KpiCard
          label="Outstanding amount"
          value={formatMoney(kpis.outstanding_amount)}
          icon={BadgeDollarSign}
          tone="rose"
        />
        <KpiCard
          label="Avg. days past due"
          value={Number(kpis.avg_days_past_due).toFixed(1)}
          icon={Clock3}
          tone="slate"
        />
        <KpiCard
          label="Collection rate"
          value={formatPercent(kpis.collection_rate)}
          hint="Paid versus due on overdue accounts"
          icon={Landmark}
          tone="emerald"
        />
      </div>

      <ChartCard title="Outstanding balance by aging bucket" subtitle="Accounts grouped by days past due.">
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={aging} margin={{ top: 4, right: 16, left: -8, bottom: 4 }}>
              <CartesianGrid stroke={GRID_STROKE} vertical={false} />
              <XAxis dataKey="bucket" tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis
                tick={AXIS_TICK}
                tickFormatter={formatCompactMoney}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value, _name, item) => [
                  formatMoney(value),
                  `${item?.payload?.accounts ?? 0} account(s)`,
                ]}
                contentStyle={TOOLTIP_STYLE}
              />
              <Bar dataKey="outstanding" fill={CHART_COLORS.violet} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Accounts needing follow-up" subtitle="Ranked by days past due, then outstanding amount.">
        <DataTable
          columns={OVERDUE_COLUMNS}
          rows={topOverdue}
          rowKey={(row) => row.loan_id}
          emptyLabel="No overdue accounts in this portfolio."
        />
      </ChartCard>
    </div>
  );
}
