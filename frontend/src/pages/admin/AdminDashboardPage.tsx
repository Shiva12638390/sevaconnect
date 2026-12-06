import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, CheckCircle2, Mail, Users } from "lucide-react";
import { apiFetch } from "../../api/client";
import { AnimatedCard, AnimatedCounter } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { formatIndianDateTime } from "../../lib/formatters";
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

  const load = async () => {
    const [volRes, evRes, boxRes] = await Promise.all([
      apiFetch<{ items: User[] }>("/volunteers"),
      apiFetch<{ items: EventItem[] }>("/events"),
      apiFetch<{ items: OutboxEntry[] }>("/admin/outbox")
    ]);
    setVolunteers(volRes.items);
    setEvents(evRes.items);
    setOutbox(boxRes.items);
  };

  useEffect(() => {
    load();
  }, []);

  const pending = volunteers.filter((v) => v.status === "pending");
  const openEvents = events.filter((e) => e.status === "open");

  const handleQuickApprove = async (id: string) => {
    await apiFetch(`/volunteers/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "approved", reason: "Approved via Admin Dashboard" })
    });
    load();
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">NGO Admin Dashboard</h1>
          <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
            Overview of volunteer onboarding, active events, and alert dispatches.
          </p>
        </div>
        <Link
          to="/admin/events"
          className="btn-tactile shrink-0 rounded-xl bg-ember-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ember-600"
        >
          + Create / Manage Events
        </Link>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatedCard className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">Total Volunteers</span>
            <Users className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 truncate text-2xl font-bold text-teal-700 dark:text-teal-300">
            <AnimatedCounter value={volunteers.length} />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.05} className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-ember-500 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">Pending Approvals</span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ember-500" />
          </div>
          <div className="mt-2 truncate text-2xl font-bold text-ember-600 dark:text-ember-400">
            <AnimatedCounter value={pending.length} />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.1} className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">Open Events</span>
            <Calendar className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 truncate text-2xl font-bold">
            <AnimatedCounter value={openEvents.length} />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.15} className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-ember-500 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">Outbox Alerts Sent</span>
            <Mail className="h-4 w-4 shrink-0 text-ember-500" />
          </div>
          <div className="mt-2 truncate text-2xl font-bold">
            <AnimatedCounter value={outbox.length} />
          </div>
        </AnimatedCard>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 truncate text-base font-bold">Pending Volunteer Approvals</h2>
            <Link to="/admin/volunteers" className="shrink-0 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
              View Roster →
            </Link>
          </div>
          {pending.length === 0 ? (
            <p className="text-sm text-slate-500">All volunteer applications are reviewed.</p>
          ) : (
            <div className="min-w-0 space-y-3">
              {pending.map((v) => {
                const subline = `${v.city} • ${v.skills.join(", ") || "No skills listed"}`;
                return (
                  <div
                    key={v.id}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <div title={v.full_name} className="truncate font-semibold [overflow-wrap:anywhere]">
                        {v.full_name}
                      </div>
                      <div title={subline} className="line-clamp-2 text-slate-500 [overflow-wrap:anywhere]">
                        {subline}
                      </div>
                    </div>
                    <button
                      onClick={() => handleQuickApprove(v.id)}
                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 truncate text-base font-bold">Recent Notification Outbox (Email / Web Push)</h2>
          {outbox.length === 0 ? (
            <p className="text-sm text-slate-500">No outbox messages dispatched yet.</p>
          ) : (
            <div className="max-h-72 min-w-0 space-y-2 overflow-y-auto">
              {outbox.slice(0, 12).map((item) => (
                <div key={item.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="shrink-0 font-semibold uppercase text-teal-700 dark:text-teal-400">
                      {item.channel} • {item.delivery_status}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatIndianDateTime(item.created_at)}
                    </span>
                  </div>
                  <div title={item.subject} className="mt-0.5 font-medium line-clamp-2 [overflow-wrap:anywhere]">
                    {item.subject}
                  </div>
                  <div title={item.recipient} className="truncate text-slate-500 [overflow-wrap:anywhere]">
                    To: {item.recipient}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-bold">Upcoming &amp; Active Events</h2>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Cause</th>
                <th className="py-2 pr-3">City</th>
                <th className="py-2 pr-3">Capacity</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="max-w-[220px] py-2.5 pr-3 font-medium">
                    <Link
                      to={`/events/${ev.id}`}
                      title={ev.title}
                      className="block truncate [overflow-wrap:anywhere] hover:underline"
                    >
                      {ev.title}
                    </Link>
                  </td>
                  <td title={ev.cause} className="max-w-[140px] truncate py-2.5 pr-3">
                    {ev.cause}
                  </td>
                  <td title={ev.city} className="max-w-[140px] truncate py-2.5 pr-3">
                    {ev.city}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3">
                    {ev.approved_count}/{ev.volunteers_needed}
                  </td>
                  <td className="py-2.5">
                    <StatusBadge value={ev.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
