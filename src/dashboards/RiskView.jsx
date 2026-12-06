import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CalendarClock, Wallet } from "lucide-react";
import { api } from "../api.js";
import useApi from "../lib/useApi.js";
import { formatCompactMoney, formatDate, formatMoney, formatNumber, formatPercent } from "../lib/format.js";
import { formatLoanStatus } from "../lib/labels.js";
import ChartCard from "../components/dashboard/ChartCard.jsx";
import DataTable from "../components/dashboard/DataTable.jsx";
import KpiCard from "../components/dashboard/KpiCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/dashboard/StateBlock.jsx";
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

export default function RiskView() {
  const { data, loading, error, retry } = useApi(() => api.risk());

  if (loading) return <LoadingState label="Loading credit risk" />;
  if (error) return <ErrorState error={error} onRetry={retry} label="Credit risk is unavailable." />;

  const { kpis, by_grade, aging, top_overdue: topOverdue, as_of: asOf } = data;
  const hasGradeData = by_grade.some((row) => Number(row.npl_principal) > 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">As of {formatDate(asOf)}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="NPL rate"
          value={formatPercent(kpis.npl_rate)}
          hint="31+ days past due"
          icon={AlertTriangle}
          tone="amber"
        />
        <KpiCard
          label="NPL exposure"
          value={formatMoney(kpis.npl_exposure)}
          icon={Wallet}
          tone="rose"
        />
        <KpiCard
          label="Early delinquency"
          value={formatNumber(kpis.early_delinquency_count)}
          hint="16–30 days past due"
          icon={CalendarClock}
          tone="slate"
        />
        <KpiCard
          label="Overdue amount"
          value={formatMoney(kpis.overdue_amount)}
          hint="Unpaid installments"
          icon={AlertTriangle}
          tone="rose"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Exposure by grade" subtitle="Total principal and the NPL portion.">
          {hasGradeData ? (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={by_grade} margin={{ top: 4, right: 16, left: -8, bottom: 4 }}>
                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="grade" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={AXIS_TICK}
                    tickFormatter={formatCompactMoney}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value, name) => [formatMoney(value), name]}
                    contentStyle={TOOLTIP_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="principal" name="Total principal" fill={CHART_COLORS.blue} radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="npl_principal"
                    name="NPL principal"
                    fill={CHART_COLORS.rose}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState label="No NPL exposure by grade in this portfolio." />
          )}
        </ChartCard>

        <ChartCard title="Overdue aging" subtitle="Unpaid installments by days past due.">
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
                    `${item?.payload?.installments ?? 0} installment(s)`,
                  ]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Bar dataKey="outstanding" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Largest overdue loans" subtitle="Ranked by days past due, then outstanding amount.">
        <DataTable
          columns={OVERDUE_COLUMNS}
          rows={topOverdue}
          rowKey={(row) => row.loan_id}
          emptyLabel="No overdue loans in this portfolio."
        />
      </ChartCard>
    </div>
  );
}
