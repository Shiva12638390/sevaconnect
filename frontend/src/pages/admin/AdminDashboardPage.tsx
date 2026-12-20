import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Calendar, CheckCircle2, Mail, Users } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import {
  formatCountLabel,
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import { EventItem, User } from "../../types";

interface OutboxEntry {
  id: string;
  channel: string;
  recipient: string;
  subject: string;
  delivery_status: string;
  created_at: string;
}

function isUpcomingOrActiveEvent(ev: EventItem): boolean {
  if (ev.status === "completed" || ev.status === "cancelled" || ev.status === "draft") {
    return false;
  }
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs > Date.now();
}

export function AdminDashboardPage() {
  const { toast } = useToast();
  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [volRes, evRes, boxRes] = await Promise.all([
        apiFetch<{ items: User[] }>("/volunteers"),
        apiFetch<{ items: EventItem[] }>("/events"),
        apiFetch<{ items: OutboxEntry[] }>("/admin/outbox")
      ]);
      setVolunteers(volRes.items);
      setEvents(evRes.items);
      setOutbox(boxRes.items);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to load admin overview.";
      setError(message);
      toast({ message, tone: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const pending = useMemo(() => volunteers.filter((v) => v.status === "pending"), [volunteers]);
  const upcomingActiveEvents = useMemo(
    () =>
      events
        .filter(isUpcomingOrActiveEvent)
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()),
    [events]
  );
  const openEventsCount = useMemo(
    () => upcomingActiveEvents.filter((e) => e.status === "open").length,
    [upcomingActiveEvents]
  );

  const handleQuickApprove = async (v: User) => {
    setError("");
    setApprovingId(v.id);
    try {
      await apiFetch(`/volunteers/${v.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "approved", reason: "Approved via Admin Dashboard" })
      });
      toast({ message: `Approved ${v.full_name}.`, tone: "success" });
      await load();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to approve volunteer.";
      setError(message);
      toast({ message, tone: "error" });
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Operations Command"
          title="NGO Admin Dashboard"
          subtitle="Overview of volunteer onboarding, active events, and alert dispatches."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/analytics"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Analytics
              </Link>
              <Link
                to="/admin/events"
                className="btn-tactile inline-flex h-10 shrink-0 items-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                + Create / Manage Events
              </Link>
            </div>
          }
        />

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {/* KPI Cards on equal-height 8px grid */}
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Volunteers"
            value={volunteers.length}
            hint="Registered in directory"
            icon={<Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
            className="glass-card h-full p-4 sm:p-5"
          />
          <StatCard
            label="Pending Approvals"
            value={pending.length}
            hint="Awaiting onboarding review"
            icon={<CheckCircle2 className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
            className="glass-card h-full p-4 sm:p-5"
          />
          <StatCard
            label="Active &amp; Upcoming"
            value={upcomingActiveEvents.length}
            hint={`${formatCountLabel(openEventsCount, "open event")} · ${formatCountLabel(events.length, "total")}`}
            icon={<Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
            className="glass-card h-full p-4 sm:p-5"
          />
          <StatCard
            label="Outbox Alerts Sent"
            value={outbox.length}
            hint="Email, SMS & push logs"
            icon={<Mail className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
            tone="slate"
            delay={0.15}
            className="glass-card h-full p-4 sm:p-5"
          />
        </div>

        {/* Equal-height mid panels */}
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="glass-card flex h-full min-w-0 flex-col overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-6 pb-4">
              <CardTitle className="min-w-0 truncate text-base">Pending Volunteer Approvals</CardTitle>
              <Link
                to="/admin/volunteers"
                className="shrink-0 text-xs font-semibold text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-teal-400"
              >
                View Roster →
              </Link>
            </CardHeader>
            <CardContent className="flex-1 p-6 pt-0">
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ) : pending.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                  title="All volunteer applications reviewed"
                  description="There are no pending onboarding requests right now."
                />
              ) : (
                <StaggerList className="max-h-72 min-w-0 space-y-3 overflow-y-auto pr-1">
                  {pending.map((v) => {
                    const subline = `${v.city || "City N/A"} · ${v.skills.join(", ") || "No skills listed"}`;
                    return (
                      <StaggerItem key={v.id} className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                          <div className="min-w-0 flex-1">
                            <div
                              title={v.full_name}
                              className="truncate font-semibold text-slate-900 dark:text-slate-100"
                            >
                              {v.full_name}
                            </div>
                            <div
                              title={subline}
                              className="truncate text-slate-500 dark:text-slate-400"
                            >
                              {subline}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            loading={approvingId === v.id}
                            aria-label={`Approve ${v.full_name}`}
                            className="shrink-0"
                            onClick={() => handleQuickApprove(v)}
                          >
                            Approve
                          </Button>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </StaggerList>
              )}
            </CardContent>
          </section>

          <section className="glass-card flex h-full min-w-0 flex-col overflow-hidden">
            <CardHeader className="p-6 pb-4">
              <CardTitle className="truncate text-base">Recent Notification Outbox (Email / Web Push)</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 p-6 pt-0">
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ) : outbox.length === 0 ? (
                <EmptyState
                  icon={<Mail className="h-5 w-5" />}
                  title="No outbox messages dispatched yet"
                  description="Announcements, reminders, and emergency alerts will appear here."
                />
              ) : (
                <div className="max-h-72 min-w-0 space-y-2 overflow-y-auto pr-1">
                  {outbox.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                          {item.channel} · {item.delivery_status}
                        </span>
                        <span
                          title={formatRelativeIst(item.created_at)}
                          className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400"
                        >
                          {formatRelativeIst(item.created_at)}
                        </span>
                      </div>
                      <div
                        title={item.subject}
                        className="mt-1.5 truncate font-medium text-slate-900 dark:text-slate-100"
                      >
                        {item.subject}
                      </div>
                      <div
                        title={item.recipient}
                        className="mt-0.5 truncate text-slate-500 dark:text-slate-400"
                      >
                        To: {item.recipient}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </section>
        </div>

        {/* Upcoming & Active Events (excludes completed/ended/cancelled/draft) */}
        <section className="glass-card min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-6 pb-4">
            <CardTitle className="text-base">Upcoming &amp; Active Events</CardTitle>
            <Link
              to="/admin/events"
              className="shrink-0 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              All Events &amp; Archive →
            </Link>
          </CardHeader>
          <CardContent className="p-6 pt-0">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : upcomingActiveEvents.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="No upcoming or active events"
                description="Completed and cancelled events are archived under Manage Events. Create a new opportunity to mobilize volunteers."
              />
            ) : (
              <>
                {/* Mobile stacked event cards (<768px) */}
                <div className="space-y-3 md:hidden">
                  {upcomingActiveEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="min-w-0 space-y-2 rounded-xl border border-slate-200/80 bg-white/60 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CauseBadge cause={ev.cause} size="sm" />
                        <StatusBadge value={ev.status} />
                      </div>
                      <Link
                        to={`/events/${ev.id}`}
                        title={ev.title}
                        className="block truncate font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                      >
                        {ev.title}
                      </Link>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <div>{formatIndianTimeRange(ev.start_at, ev.end_at)} IST</div>
                        <div className="mt-0.5 font-medium text-teal-700 dark:text-teal-300">
                          {formatRelativeIst(ev.start_at)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <span title={ev.city} className="max-w-[160px] truncate">{ev.city}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {formatIndianNumber(ev.approved_count)}/{formatIndianNumber(ev.volunteers_needed)} slots
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table (>=768px) */}
                <div className="hidden max-w-full overflow-x-auto md:block">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="w-[28%] py-2.5 pr-4 font-semibold">Title</th>
                        <th className="w-[14%] py-2.5 pr-4 font-semibold">Cause</th>
                        <th className="w-[14%] py-2.5 pr-4 font-semibold">City</th>
                        <th className="w-[24%] py-2.5 pr-4 font-semibold">Schedule (IST)</th>
                        <th className="w-[10%] py-2.5 pr-4 font-semibold">Capacity</th>
                        <th className="w-[10%] py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {upcomingActiveEvents.map((ev) => (
                        <tr
                          key={ev.id}
                          className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                        >
                          <td className="py-3 pr-4 font-medium">
                            <Link
                              to={`/events/${ev.id}`}
                              title={ev.title}
                              className="block truncate text-slate-900 hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-teal-400"
                            >
                              {ev.title}
                            </Link>
                          </td>
                          <td className="py-3 pr-4">
                            <CauseBadge cause={ev.cause} size="sm" />
                          </td>
                          <td
                            title={ev.city}
                            className="truncate py-3 pr-4 text-slate-600 dark:text-slate-300"
                          >
                            {ev.city}
                          </td>
                          <td className="py-3 pr-4">
                            <div
                              title={`${formatIndianTimeRange(ev.start_at, ev.end_at)} IST`}
                              className="truncate text-slate-700 dark:text-slate-200"
                            >
                              {formatIndianTimeRange(ev.start_at, ev.end_at)} IST
                            </div>
                            <div
                              title={formatRelativeIst(ev.start_at)}
                              className="truncate text-[11px] text-teal-700 dark:text-teal-400"
                            >
                              {formatRelativeIst(ev.start_at)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap py-3 pr-4 font-medium tabular-nums">
                            {formatIndianNumber(ev.approved_count)}/{formatIndianNumber(ev.volunteers_needed)}
                          </td>
                          <td className="py-3">
                            <StatusBadge value={ev.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </section>
      </div>
    </PageTransition>
  );
}
