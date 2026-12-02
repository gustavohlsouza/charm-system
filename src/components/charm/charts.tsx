import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { money } from "@/features/charm/logic";
const chartColors = {
  sage: "var(--sage)",
  primary: "var(--primary)",
  grid: "var(--chart-grid)",
  muted: "var(--muted-foreground)",
  card: "var(--card)",
  border: "var(--border)",
};
export function RevenueChart({
  data,
}: {
  data: { label: string; income: number; expenses: number }[];
}) {
  return (
    <div className="chart-container">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 18, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chartColors.sage} stopOpacity={0.16} />
              <stop offset="100%" stopColor={chartColors.sage} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 4" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: chartColors.muted, fontSize: 10 }}
            dy={8}
            minTickGap={20}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: chartColors.muted, fontSize: 10 }}
            tickFormatter={(value) =>
              Number(value) >= 1000 ? `${Number(value) / 1000} mil` : String(value)
            }
            width={45}
          />
          <Tooltip
            formatter={(value, name) => [
              money(Number(value)),
              name === "income" ? "Entradas" : "Despesas",
            ]}
            contentStyle={{
              background: chartColors.card,
              borderColor: chartColors.border,
              borderRadius: 6,
              fontSize: 11,
            }}
          />
          <Area
            type="monotone"
            dataKey="income"
            stroke={chartColors.sage}
            strokeWidth={2}
            fill="url(#revenue-fill)"
          />
          <Area
            type="monotone"
            dataKey="expenses"
            stroke={chartColors.primary}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            fill="none"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function RankingChart({ data }: { data: { name: string; count: number }[] }) {
  return (
    <div className="h-[240px] px-4 pb-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 5, right: 20, top: 10 }}>
          <CartesianGrid horizontal={false} stroke={chartColors.grid} />
          <XAxis
            type="number"
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: chartColors.muted }}
          />
          <YAxis
            dataKey="name"
            type="category"
            width={115}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: chartColors.muted }}
          />
          <Tooltip
            cursor={false}
            formatter={(value) => [value, "Atendimentos"]}
            contentStyle={{
              background: chartColors.card,
              borderColor: chartColors.border,
              borderRadius: 6,
              fontSize: 11,
            }}
          />
          <Bar dataKey="count" barSize={16} radius={[0, 4, 4, 0]}>
            {data.map((item, i) => (
              <Cell key={item.name} fill={i % 2 ? chartColors.primary : chartColors.sage} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
