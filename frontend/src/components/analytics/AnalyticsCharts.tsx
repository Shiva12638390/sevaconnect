import React, { useMemo } from "react";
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
import { Activity, Award, BarChart3, QrCode, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatIndianDateTime, formatIndianNumber, formatRelativeIst } from "@/lib/formatters";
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
  const causeTotalHours = useMemo(
    () =>
      Number(
        overview.hours_by_cause.reduce((acc, row) => acc + Number(row.hours || 0), 0).toFixed(2)
      ),
    [overview.hours_by_cause]
  );

  const funnelData = useMemo(
    () => [
      { stage: "Registered", count: overview.kpis.volunteers_registered },
      { stage: "Confirmed", count: overview.kpis.volunteers_confirmed },
      { stage: "Attended", count: overview.kpis.volunteers_attended }
    ],
    [
      overview.kpis.volunteers_registered,
      overview.kpis.volunteers_confirmed,
      overview.kpis.volunteers_attended
    ]
  );

  return (
    <div className="space-y-6">
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        {/* Hours & Slots by Cause */}
        <section className="glass-card flex h-full min-w-0 flex-col">
          <CardHeader className="p-6 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Events, Slots &amp; Verified Hours by Cause</span>
              </CardTitle>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                Sum: {causeTotalHours.toFixed(1)} hrs (Reconciled: {overview.kpis.total_verified_hours.toFixed(1)} hrs)
              </span>
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-6 pt-2">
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
        </section>

        {/* Participation Reconciliation Funnel + Status Pie */}
        <section className="glass-card flex h-full min-w-0 flex-col">
          <CardHeader className="p-6 pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Participation Funnel (Registered → Confirmed → Attended)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-6 pt-2">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#cbd5e1"} opacity={0.45} />
                  <XAxis dataKey="stage" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Unique Volunteers" radius={[6, 6, 0, 0]}>
                    {funnelData.map((entry, idx) => (
                      <Cell key={entry.stage} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </section>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        {/* Volunteer Status & Top Cities */}
        <section className="glass-card flex h-full min-w-0 flex-col">
          <CardHeader className="p-6 pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Volunteer Distribution by Status &amp; Top Cities</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-6 pt-2">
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
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/80 px-3 py-1.5 dark:bg-slate-900/70"
                  >
                    <span title={c.city} className="truncate">{c.city}</span>
                    <span className="shrink-0 font-bold text-teal-700 dark:text-teal-400">
                      {formatIndianNumber(c.count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </section>

        {/* Top Volunteers + Recent Scans */}
        <section className="glass-card flex h-full min-w-0 flex-col">
          <CardHeader className="p-6 pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Award className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Top Volunteers &amp; Recent QR Scans (IST)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-4 p-6 pt-2">
            <div className="space-y-1.5 text-xs">
              {overview.top_volunteers.slice(0, 5).map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/80 px-3 py-1.5 dark:bg-slate-900/70"
                >
                  <div className="min-w-0 flex-1">
                    <span title={v.full_name} className="block truncate font-semibold">
                      {v.full_name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {v.city || "India"} · {v.events_completed} events
                    </span>
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-teal-700 dark:text-teal-300">
                    {v.hours.toFixed(1)} hrs
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <QrCode className="h-3.5 w-3.5 text-teal-600" />
                Recent QR Scans
              </div>
              {overview.recent_scans.length === 0 ? (
                <EmptyState
                  title="No QR scans in selected range"
                  description="Check-in and check-out scan records will appear here."
                  className="py-4"
                />
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {overview.recent_scans.map((scan) => {
                    const outcomeVal = scan.outcome || scan.result || "unknown";
                    const methodVal = scan.scan_type || scan.method || "qr";
                    const reasonVal = scan.reason || scan.notes || "—";
                    return (
                      <div
                        key={scan.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge value={methodVal} />
                            <StatusBadge value={outcomeVal} />
                          </div>
                          <div title={reasonVal} className="mt-1 truncate text-[11px] text-slate-600 dark:text-slate-300">
                            {reasonVal}
                          </div>
                        </div>
                        <span
                          title={formatRelativeIst(scan.scanned_at)}
                          className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400"
                        >
                          {formatIndianDateTime(scan.scanned_at)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </section>
      </div>
    </div>
  );
}
