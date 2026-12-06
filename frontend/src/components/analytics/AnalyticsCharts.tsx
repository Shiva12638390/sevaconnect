import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Activity, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatIndianNumber } from "@/lib/formatters";
import type { AnalyticsOverview } from "@/pages/admin/AnalyticsAuditPage";

const CHART_COLORS = ["#0f766e", "#14b8a6", "#f59e0b", "#64748b", "#ef4444", "#0284c7"];

export default function AnalyticsCharts({
  overview,
  isDark,
  tickColor,
  tooltipStyle
}: {
  overview: AnalyticsOverview;
  isDark: boolean;
  tickColor: string;
  tooltipStyle: React.CSSProperties;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Events, Slots &amp; Verified Hours by Cause</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.hours_by_cause}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#cbd5e1"} opacity={0.45} />
                <XAxis dataKey="cause" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11, color: tickColor }} />
                <Bar dataKey="approved_slots" name="Approved Slots" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="hours" name="Verified Hours" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Volunteer Distribution by Status &amp; Top Cities</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.volunteers_by_status}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    outerRadius={70}
                    label
                  >
                    {overview.volunteers_by_status.map((entry, idx) => (
                      <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, color: tickColor }} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-slate-500 dark:text-slate-400">Volunteers by City</div>
              {overview.volunteers_by_city.map((c) => (
                <div
                  key={c.city}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-900"
                >
                  <span className="truncate">{c.city}</span>
                  <span className="font-bold text-teal-700 dark:text-teal-400">
                    {formatIndianNumber(c.count)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
