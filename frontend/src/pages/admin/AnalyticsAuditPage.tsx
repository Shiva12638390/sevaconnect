import { Suspense, lazy, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldAlert } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, AnimatedCounter, PageTransition } from "../../components/motion/MotionPrimitives";
import { PageHeader } from "../../components/shared/PageHeader";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Skeleton } from "../../components/ui/skeleton";
import { useTheme } from "../../contexts/ThemeContext";
import { formatCountLabel, formatIndianDateTime, formatIndianNumber } from "../../lib/formatters";

const AnalyticsCharts = lazy(() => import("../../components/analytics/AnalyticsCharts"));

export interface AnalyticsOverview {
  kpis: {
    total_volunteers: number;
    approved_volunteers: number;
    pending_volunteers: number;
    total_events: number;
    completed_events: number;
    total_verified_hours: number;
    retention_rate_pct: number;
    average_event_rating: number;
  };
  hours_by_cause: Array<{ cause: string; events: number; approved_slots: number; hours: number }>;
  volunteers_by_status: Array<{ status: string; count: number }>;
  volunteers_by_city: Array<{ city: string; count: number }>;
  top_volunteers: Array<{ id: string; full_name: string; city: string; hours: number; events_completed: number }>;
  recent_scans: Array<{
    id: string;
    result: string;
    method: string;
    scanned_at: string;
    notes?: string;
  }>;
}

interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  ip_address?: string;
  details: Record<string, unknown>;
  created_at: string;
}

export function AnalyticsAuditPage() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const tickColor = isDark ? "#cbd5e1" : "#475569";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#e2e8f0",
    color: isDark ? "#f8fafc" : "#0f172a",
    borderRadius: "12px",
    fontSize: "12px"
  };

  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = async (act = actionFilter, resType = resourceFilter) => {
    const params = new URLSearchParams();
    if (act.trim()) params.set("action", act.trim());
    if (resType.trim()) params.set("resource_type", resType.trim());
    const qs = params.toString() ? `?${params.toString()}` : "";
    const logData = await apiFetch<{ items: AuditLogItem[] }>(`/admin/audit-logs${qs}`);
    setLogs(logData.items);
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [ov] = await Promise.all([apiFetch<AnalyticsOverview>("/analytics/overview"), loadLogs("", "")]);
        setOverview(ov);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load analytics dashboard.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Platform Intelligence"
          title={t("pages.analyticsTitle")}
          subtitle={t("pages.analyticsSubtitle")}
        />

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {loading && !overview ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        ) : (
          overview && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <AnimatedCard className="rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-5 shadow-sm">
                  <div className="text-xs font-medium text-muted-foreground">Approved / Total Volunteers</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                    <AnimatedCounter value={overview.kpis.approved_volunteers} /> /{" "}
                    {formatIndianNumber(overview.kpis.total_volunteers)}
                  </div>
                  <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                    {formatIndianNumber(overview.kpis.pending_volunteers)} pending review
                  </div>
                </AnimatedCard>
                <AnimatedCard delay={0.05} className="rounded-2xl border border-border border-t-2 border-t-emerald-600 bg-card p-5 shadow-sm">
                  <div className="text-xs font-medium text-muted-foreground">Total Verified Hours</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    <AnimatedCounter value={overview.kpis.total_verified_hours} decimals={1} suffix=" hrs" />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {formatCountLabel(overview.kpis.total_events, "active & past event", "active & past events")}
                  </div>
                </AnimatedCard>
                <AnimatedCard delay={0.1} className="rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-5 shadow-sm">
                  <div className="text-xs font-medium text-muted-foreground">Volunteer Retention Rate</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                    <AnimatedCounter value={overview.kpis.retention_rate_pct} decimals={1} suffix="%" />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">2+ completed events</div>
                </AnimatedCard>
                <AnimatedCard delay={0.15} className="rounded-2xl border border-border border-t-2 border-t-ember-500 bg-card p-5 shadow-sm">
                  <div className="text-xs font-medium text-muted-foreground">Average Event Rating</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-ember-600 dark:text-ember-400">
                    <AnimatedCounter value={overview.kpis.average_event_rating} decimals={2} suffix=" ★" />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {formatCountLabel(overview.kpis.completed_events, "completed event", "completed events")}
                  </div>
                </AnimatedCard>
              </div>

              <Suspense
                fallback={
                  <div className="grid gap-6 lg:grid-cols-2">
                    <Skeleton className="h-80 w-full rounded-2xl" />
                    <Skeleton className="h-80 w-full rounded-2xl" />
                  </div>
                }
              >
                <AnalyticsCharts
                  overview={overview}
                  isDark={isDark}
                  tickColor={tickColor}
                  tooltipStyle={tooltipStyle}
                />
              </Suspense>
            </>
          )
        )}

        {/* Immutable Audit Logs */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldAlert className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                Security &amp; Activity Audit Log
              </CardTitle>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadLogs(actionFilter, resourceFilter);
                }}
                className="flex min-w-0 flex-wrap gap-2"
              >
                <Input
                  aria-label="Filter audit logs by action"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  placeholder="Action (e.g. volunteer_approved)"
                  className="w-48"
                />
                <Input
                  aria-label="Filter audit logs by resource"
                  value={resourceFilter}
                  onChange={(e) => setResourceFilter(e.target.value)}
                  placeholder="Resource (e.g. user, event)"
                  className="w-44"
                />
                <Button type="submit" size="sm">
                  Filter Logs
                </Button>
              </form>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <th className="py-2 pr-3 font-semibold">Timestamp</th>
                    <th className="py-2 pr-3 font-semibold">Actor Role</th>
                    <th className="py-2 pr-3 font-semibold">Action</th>
                    <th className="py-2 pr-3 font-semibold">Resource</th>
                    <th className="py-2 pr-3 font-semibold">IP</th>
                    <th className="py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b border-slate-100 dark:border-slate-800/70">
                      <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                        {formatIndianDateTime(log.created_at)}
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{log.actor_role}</td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-3">
                        {log.resource_type} {log.resource_id ? `(${log.resource_id.slice(-6)})` : ""}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{log.ip_address || "—"}</td>
                      <td className="max-w-[260px] break-all py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No matching audit records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
