import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Filter,
  ShieldAlert
} from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { AnimatedCard, AnimatedCounter, PageTransition } from "../../components/motion/MotionPrimitives";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useTheme } from "../../contexts/ThemeContext";
import {
  formatCountLabel,
  formatIndianDateTime,
  formatIndianNumber,
  formatRelativeIst
} from "../../lib/formatters";
import type { AuditLogItem } from "../../types";

const AnalyticsCharts = lazy(() => import("../../components/analytics/AnalyticsCharts"));

export interface AnalyticsOverview {
  kpis: {
    total_volunteers: number;
    approved_volunteers: number;
    pending_volunteers: number;
    total_events: number;
    completed_events: number;
    upcoming_events?: number;
    ongoing_events?: number;
    volunteers_registered: number;
    volunteers_confirmed: number;
    volunteers_attended: number;
    no_show_rate_pct: number;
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
    outcome?: string;
    result?: string;
    scan_type?: string;
    method?: string;
    scanned_at: string;
    reason?: string;
    notes?: string;
  }>;
}

const ROLE_OPTIONS = [
  { value: "all", label: "All Actor Roles" },
  { value: "admin", label: "Admin" },
  { value: "coordinator", label: "Coordinator" },
  { value: "volunteer", label: "Volunteer" }
];

const AUDIT_PAGE_SIZE = 25;

function formatValuePreview(val: Record<string, unknown> | null | undefined): string {
  if (!val || Object.keys(val).length === 0) return "—";
  return Object.entries(val)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

export function AnalyticsAuditPage() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { toast } = useToast();
  const isDark = theme === "dark";
  const tickColor = isDark ? "#cbd5e1" : "#475569";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#e2e8f0",
    color: isDark ? "#f8fafc" : "#0f172a",
    borderRadius: "12px",
    fontSize: "12px"
  };

  // Analytics IST date range filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Audit log filters & pagination
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [logPage, setLogPage] = useState(1);
  const [logSearch, setLogSearch] = useState("");
  const [actorRoleFilter, setActorRoleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [logDateFrom, setLogDateFrom] = useState("");
  const [logDateTo, setLogDateTo] = useState("");
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

  const loadOverview = useCallback(
    async (from = dateFrom, to = dateTo) => {
      setLoadingOverview(true);
      try {
        const params = new URLSearchParams();
        if (from) params.set("date_from", `${from}T00:00:00+05:30`);
        if (to) params.set("date_to", `${to}T23:59:59+05:30`);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const ov = await apiFetch<AnalyticsOverview>(`/analytics/overview${qs}`);
        setOverview(ov);
      } catch (err) {
        toast({
          message: err instanceof ApiError ? err.message : "Failed to load analytics overview.",
          tone: "error"
        });
      } finally {
        setLoadingOverview(false);
      }
    },
    [dateFrom, dateTo, toast]
  );

  const buildAuditQueryString = useCallback(
    (pageOverride?: number) => {
      const params = new URLSearchParams();
      if (logSearch.trim()) params.set("q", logSearch.trim());
      if (actorRoleFilter !== "all") params.set("actor_role", actorRoleFilter);
      if (actionFilter.trim()) params.set("action", actionFilter.trim());
      if (resourceFilter.trim()) params.set("resource_type", resourceFilter.trim());
      if (logDateFrom) params.set("date_from", `${logDateFrom}T00:00:00+05:30`);
      if (logDateTo) params.set("date_to", `${logDateTo}T23:59:59+05:30`);
      if (pageOverride !== undefined) {
        params.set("page", String(pageOverride));
        params.set("page_size", String(AUDIT_PAGE_SIZE));
      }
      return params.toString() ? `?${params.toString()}` : "";
    },
    [logSearch, actorRoleFilter, actionFilter, resourceFilter, logDateFrom, logDateTo]
  );

  const loadLogs = useCallback(
    async (targetPage = logPage) => {
      setLoadingLogs(true);
      try {
        const qs = buildAuditQueryString(targetPage);
        const logData = await apiFetch<{ items: AuditLogItem[]; total: number }>(`/admin/audit-logs${qs}`);
        setLogs(logData.items);
        setTotalLogs(logData.total ?? logData.items.length);
      } catch (err) {
        toast({
          message: err instanceof ApiError ? err.message : "Failed to load audit logs.",
          tone: "error"
        });
      } finally {
        setLoadingLogs(false);
      }
    },
    [buildAuditQueryString, logPage, toast]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadLogs(logPage);
  }, [logPage, actorRoleFilter]);

  const applyDatePreset = (days: number | null) => {
    if (days === null) {
      setDateFrom("");
      setDateTo("");
      loadOverview("", "");
      return;
    }
    const now = new Date();
    const past = new Date(Date.now() - days * 86400000);
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(d);
    const fromStr = fmt(past);
    const toStr = fmt(now);
    setDateFrom(fromStr);
    setDateTo(toStr);
    loadOverview(fromStr, toStr);
  };

  const handleExportAudit = async (ext: "csv" | "pdf") => {
    setExporting(ext);
    try {
      const qs = buildAuditQueryString(undefined);
      await downloadAuthenticatedFile(`/admin/audit-logs/export.${ext}${qs}`, `audit-logs.${ext}`);
      toast({ message: `Exported audit-logs.${ext}`, tone: "success" });
    } catch (err) {
      toast({
        message: err instanceof ApiError ? err.message : `Failed to export ${ext.toUpperCase()}.`,
        tone: "error"
      });
    } finally {
      setExporting(null);
    }
  };

  const totalLogPages = Math.max(1, Math.ceil(totalLogs / AUDIT_PAGE_SIZE));

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Platform Intelligence"
          title={t("pages.analyticsTitle")}
          subtitle={t("pages.analyticsSubtitle")}
        />

        {/* IST Date-Range Filter Bar */}
        <section className="glass-card p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="analytics-from">From Date (IST)</Label>
                <Input
                  id="analytics-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="analytics-to">To Date (IST)</Label>
                <Input
                  id="analytics-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
              <Button type="button" size="sm" className="h-10" onClick={() => loadOverview(dateFrom, dateTo)}>
                <Filter className="h-3.5 w-3.5" /> Apply IST Range
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => applyDatePreset(7)}>
                Last 7 Days
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDatePreset(30)}>
                Last 30 Days
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDatePreset(null)}>
                All Time
              </Button>
            </div>
          </div>
        </section>

        {loadingOverview && !overview ? (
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
              {/* Reconciled KPIs */}
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <AnimatedCard className="glass-card h-full border-teal-500/35 p-5">
                  <div className="text-xs font-medium text-muted-foreground">Registered / Confirmed</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                    <AnimatedCounter value={overview.kpis.volunteers_registered} /> /{" "}
                    {formatIndianNumber(overview.kpis.volunteers_confirmed)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {formatIndianNumber(overview.kpis.approved_volunteers)} approved accounts (
                    {formatIndianNumber(overview.kpis.pending_volunteers)} pending)
                  </div>
                </AnimatedCard>

                <AnimatedCard delay={0.05} className="glass-card h-full border-emerald-500/35 p-5">
                  <div className="text-xs font-medium text-muted-foreground">Attended &amp; No-Show Rate</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    <AnimatedCounter value={overview.kpis.volunteers_attended} />{" "}
                    <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                      ({overview.kpis.no_show_rate_pct.toFixed(1)}% no-show)
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Retention: {overview.kpis.retention_rate_pct.toFixed(1)}% (2+ events)
                  </div>
                </AnimatedCard>

                <AnimatedCard delay={0.1} className="glass-card h-full border-teal-500/35 p-5">
                  <div className="text-xs font-medium text-muted-foreground">Verified Attendance Hours</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                    <AnimatedCounter value={overview.kpis.total_verified_hours} decimals={1} suffix=" hrs" />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Single source of truth (approved/adjusted)
                  </div>
                </AnimatedCard>

                <AnimatedCard delay={0.15} className="glass-card h-full border-ember-500/35 p-5">
                  <div className="text-xs font-medium text-muted-foreground">Completed Events &amp; Rating</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-ember-600 dark:text-ember-400">
                    <AnimatedCounter value={overview.kpis.completed_events} />{" "}
                    <span className="text-sm font-bold">
                      · {overview.kpis.average_event_rating.toFixed(2)} ★
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {formatCountLabel(overview.kpis.total_events, "total event")}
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
        <section className="glass-card min-w-0 overflow-hidden">
          <CardHeader className="space-y-4 p-6 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldAlert className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                Security &amp; Activity Audit Log
              </CardTitle>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={exporting === "csv"}
                  onClick={() => handleExportAudit("csv")}
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={exporting === "pdf"}
                  onClick={() => handleExportAudit("pdf")}
                >
                  <FileText className="h-3.5 w-3.5" /> Export PDF
                </Button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLogPage(1);
                loadLogs(1);
              }}
              className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
            >
              <div className="lg:col-span-3">
                <Label htmlFor="audit-search">Search</Label>
                <Input
                  id="audit-search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Actor ID, IP, action..."
                />
              </div>
              <div className="lg:col-span-2">
                <Label htmlFor="audit-role">Actor Role</Label>
                <Select
                  value={actorRoleFilter}
                  items={ROLE_OPTIONS}
                  onValueChange={(v) => {
                    if (v) {
                      setActorRoleFilter(v);
                      setLogPage(1);
                    }
                  }}
                >
                  <SelectTrigger id="audit-role" aria-label="Filter audit logs by role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="lg:col-span-2">
                <Label htmlFor="audit-action">Action</Label>
                <Input
                  id="audit-action"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  placeholder="e.g. event_updated"
                />
              </div>
              <div className="lg:col-span-2">
                <Label htmlFor="audit-from">From (IST)</Label>
                <Input
                  id="audit-from"
                  type="date"
                  value={logDateFrom}
                  onChange={(e) => setLogDateFrom(e.target.value)}
                />
              </div>
              <div className="lg:col-span-2">
                <Label htmlFor="audit-to">To (IST)</Label>
                <Input
                  id="audit-to"
                  type="date"
                  value={logDateTo}
                  onChange={(e) => setLogDateTo(e.target.value)}
                />
              </div>
              <div className="lg:col-span-1">
                <Button type="submit" size="sm" className="h-10 w-full">
                  Filter
                </Button>
              </div>
            </form>
          </CardHeader>

          <CardContent className="p-6 pt-0">
            {loadingLogs ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-3 font-semibold">Timestamp (IST)</th>
                        <th className="py-2.5 pr-3 font-semibold">Actor</th>
                        <th className="py-2.5 pr-3 font-semibold">Action</th>
                        <th className="py-2.5 pr-3 font-semibold">Resource</th>
                        <th className="py-2.5 pr-3 font-semibold">Before → After Diff</th>
                        <th className="py-2.5 font-semibold">IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => {
                        const hasDiff = Boolean(log.before_value || log.after_value);
                        const beforeStr = formatValuePreview(log.before_value);
                        const afterStr = formatValuePreview(log.after_value);
                        return (
                          <tr key={log.id} className="border-b border-slate-100 dark:border-slate-800/70">
                            <td
                              title={formatRelativeIst(log.created_at)}
                              className="whitespace-nowrap py-2.5 pr-3 align-top text-slate-500 dark:text-slate-400"
                            >
                              {formatIndianDateTime(log.created_at)}
                            </td>
                            <td className="py-2.5 pr-3 align-top">
                              <StatusBadge value={log.actor_role || "system"} />
                            </td>
                            <td
                              title={log.action}
                              className="max-w-[180px] truncate py-2.5 pr-3 align-top font-mono font-semibold text-teal-700 dark:text-teal-400"
                            >
                              {log.action}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3 align-top">
                              {log.resource_type} {log.resource_id ? `(${log.resource_id.slice(-6)})` : ""}
                            </td>
                            <td className="max-w-[320px] py-2.5 pr-3 align-top font-mono text-[11px]">
                              {hasDiff ? (
                                <div className="space-y-1">
                                  {log.before_value && (
                                    <div
                                      title={beforeStr}
                                      className="truncate rounded bg-rose-50 px-2 py-0.5 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                                    >
                                      − {beforeStr}
                                    </div>
                                  )}
                                  {log.after_value && (
                                    <div
                                      title={afterStr}
                                      className="truncate rounded bg-emerald-50 px-2 py-0.5 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                                    >
                                      + {afterStr}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span
                                  title={JSON.stringify(log.details)}
                                  className="block truncate text-slate-600 dark:text-slate-300"
                                >
                                  {JSON.stringify(log.details)}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-2.5 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {log.ip_address || "—"}
                            </td>
                          </tr>
                        );
                      })}
                      {logs.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            No matching audit records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">
                    Page {logPage} of {totalLogPages} · {formatIndianNumber(totalLogs)} records
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={logPage <= 1}
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={logPage >= totalLogPages}
                      onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </section>
      </div>
    </PageTransition>
  );
}
