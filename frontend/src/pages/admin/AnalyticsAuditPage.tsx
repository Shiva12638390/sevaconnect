import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { Activity, BarChart3, ShieldAlert } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, AnimatedCounter } from "../../components/motion/MotionPrimitives";
import { useTheme } from "../../contexts/ThemeContext";
import { formatIndianDateTime } from "../../lib/formatters";

interface AnalyticsOverview {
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

const CHART_COLORS = ["#0f766e", "#14b8a6", "#f59e0b", "#64748b", "#ef4444", "#0284c7"];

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
      try {
        const [ov] = await Promise.all([apiFetch<AnalyticsOverview>("/analytics/overview"), loadLogs("", "")]);
        setOverview(ov);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load analytics dashboard.");
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("pages.analyticsTitle")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t("pages.analyticsSubtitle")}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {overview && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AnimatedCard className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Approved / Total Volunteers</div>
              <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-400">
                <AnimatedCounter value={overview.kpis.approved_volunteers} /> / {overview.kpis.total_volunteers}
              </div>
              <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                {overview.kpis.pending_volunteers} pending review
              </div>
            </AnimatedCard>
            <AnimatedCard delay={0.05} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Total Verified Hours</div>
              <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-400">
                <AnimatedCounter value={overview.kpis.total_verified_hours} decimals={1} suffix=" hrs" />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{overview.kpis.total_events} active & past events</div>
            </AnimatedCard>
            <AnimatedCard delay={0.1} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Volunteer Retention Rate</div>
              <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-400">
                <AnimatedCounter value={overview.kpis.retention_rate_pct} decimals={1} suffix="%" />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">2+ completed events</div>
            </AnimatedCard>
            <AnimatedCard delay={0.15} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Average Event Rating</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                <AnimatedCounter value={overview.kpis.average_event_rating} decimals={2} suffix=" ★" />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{overview.kpis.completed_events} completed events</div>
            </AnimatedCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center gap-2 font-bold text-sm">
                <BarChart3 className="h-4 w-4 text-teal-600" />
                <span>Events, Slots & Verified Hours by Cause</span>
              </div>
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
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center gap-2 font-bold text-sm">
                <Activity className="h-4 w-4 text-teal-600" />
                <span>Volunteer Distribution by Status & Top Cities</span>
              </div>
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
                  <div className="font-semibold text-slate-500">Volunteers by City</div>
                  {overview.volunteers_by_city.map((c) => (
                    <div key={c.city} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-950">
                      <span>{c.city}</span>
                      <span className="font-bold text-teal-700 dark:text-teal-400">{c.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Immutable Audit Logs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            <h2 className="text-lg font-bold">Security & Activity Audit Log</h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadLogs(actionFilter, resourceFilter);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Action (e.g. volunteer_approved)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              placeholder="Resource (e.g. user, event)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Filter Logs
            </button>
          </form>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">Actor Role</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Resource</th>
                <th className="py-2 pr-3">IP</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-b border-slate-100 dark:border-slate-800/70">
                  <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                    {formatIndianDateTime(log.created_at)}
                  </td>
                  <td className="py-2 pr-3 capitalize">{log.actor_role}</td>
                  <td className="py-2 pr-3 font-mono font-semibold text-teal-700 dark:text-teal-400">{log.action}</td>
                  <td className="py-2 pr-3">
                    {log.resource_type} {log.resource_id ? `(${log.resource_id.slice(-6)})` : ""}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px]">{log.ip_address || "—"}</td>
                  <td className="py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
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
      </section>
    </div>
  );
}
