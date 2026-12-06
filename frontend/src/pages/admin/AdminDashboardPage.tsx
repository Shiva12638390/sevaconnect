import { useEffect, useState } from "react";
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
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { formatIndianDateTime, formatIndianNumber } from "../../lib/formatters";
import { EventItem, User } from "../../types";

interface OutboxEntry {
  id: string;
  channel: string;
  recipient: string;
  subject: string;
  delivery_status: string;
  created_at: string;
}

export function AdminDashboardPage() {
  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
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
      setError(err instanceof ApiError ? err.message : "Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const pending = volunteers.filter((v) => v.status === "pending");
  const openEvents = events.filter((e) => e.status === "open");

  const handleQuickApprove = async (v: User) => {
    setError("");
    setNotice("");
    setApprovingId(v.id);
    try {
      await apiFetch(`/volunteers/${v.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "approved", reason: "Approved via Admin Dashboard" })
      });
      setNotice(`Approved ${v.full_name}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to approve volunteer.");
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
                to="/admin/analytics"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Analytics
              </Link>
              <Link
                to="/admin/events"
                className="btn-tactile inline-flex h-10 shrink-0 items-center rounded-xl bg-ember-500 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-ember-600"
              >
                + Create / Manage Events
              </Link>
            </div>
          }
        />

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Volunteers"
            value={volunteers.length}
            hint="Registered in directory"
            icon={<Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
          />
          <StatCard
            label="Pending Approvals"
            value={pending.length}
            hint="Awaiting onboarding review"
            icon={<CheckCircle2 className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
          />
          <StatCard
            label="Open Events"
            value={openEvents.length}
            hint={`${formatIndianNumber(events.length)} total events`}
            icon={<Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
          />
          <StatCard
            label="Outbox Alerts Sent"
            value={outbox.length}
            hint="Email, SMS & push logs"
            icon={<Mail className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
            tone="slate"
            delay={0.15}
          />
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle className="min-w-0 truncate text-base">Pending Volunteer Approvals</CardTitle>
              <Link to="/admin/volunteers" className="shrink-0 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
                View Roster -&gt;
              </Link>
            </CardHeader>
            <CardContent>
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
                <StaggerList className="min-w-0 space-y-3">
                  {pending.map((v) => {
                    const subline = `${v.city} · ${v.skills.join(", ") || "No skills listed"}`;
                    return (
                      <StaggerItem key={v.id} className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                          <div className="min-w-0 flex-1">
                            <div title={v.full_name} className="truncate font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                              {v.full_name}
                            </div>
                            <div title={subline} className="line-clamp-2 text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                              {subline}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            loading={approvingId === v.id}
                            className="shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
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
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="truncate text-base">Recent Notification Outbox (Email / Web Push)</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2.5">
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
                    <div key={item.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                          {item.channel} · {item.delivery_status}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatIndianDateTime(item.created_at)}
                        </span>
                      </div>
                      <div title={item.subject} className="mt-1.5 font-medium text-slate-900 line-clamp-2 [overflow-wrap:anywhere] dark:text-slate-100">
                        {item.subject}
                      </div>
                      <div title={item.recipient} className="mt-0.5 truncate text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                        To: {item.recipient}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Upcoming &amp; Active Events</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : events.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="No events created yet"
                description="Use Create / Manage Events to publish your first volunteer opportunity."
              />
            ) : (
              <>
                {/* Mobile stacked event cards (<768px) */}
                <div className="space-y-3 md:hidden">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="space-y-2 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CauseBadge cause={ev.cause} size="sm" />
                        <StatusBadge value={ev.status} />
                      </div>
                      <Link
                        to={`/events/${ev.id}`}
                        className="block font-semibold text-slate-900 [overflow-wrap:anywhere] hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                      >
                        {ev.title}
                      </Link>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                        <span>{ev.city}</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatIndianNumber(ev.approved_count)}/{formatIndianNumber(ev.volunteers_needed)} slots
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table (>=768px) */}
                <div className="hidden max-w-full overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-3 font-semibold">Title</th>
                        <th className="py-2.5 pr-3 font-semibold">Cause</th>
                        <th className="py-2.5 pr-3 font-semibold">City</th>
                        <th className="py-2.5 pr-3 font-semibold">Capacity</th>
                        <th className="py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {events.map((ev) => (
                        <tr key={ev.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                          <td className="max-w-[260px] py-3 pr-3 font-medium">
                            <Link
                              to={`/events/${ev.id}`}
                              title={ev.title}
                              className="block truncate text-slate-900 [overflow-wrap:anywhere] hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-teal-400"
                            >
                              {ev.title}
                            </Link>
                          </td>
                          <td className="py-3 pr-3">
                            <CauseBadge cause={ev.cause} size="sm" />
                          </td>
                          <td title={ev.city} className="max-w-[140px] truncate py-3 pr-3 text-slate-600 dark:text-slate-300">
                            {ev.city}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-3 font-medium">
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
        </Card>
      </div>
    </PageTransition>
  );
}
