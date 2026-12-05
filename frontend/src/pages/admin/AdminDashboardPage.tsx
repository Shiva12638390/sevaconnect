import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, CheckCircle2, Mail, Users } from "lucide-react";
import { apiFetch } from "../../api/client";
import { AnimatedCard, AnimatedCounter } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">NGO Admin Dashboard</h1>
          <p className="text-xs text-slate-500">Overview of volunteer onboarding, active events, and alert dispatches.</p>
        </div>
        <Link
          to="/admin/events"
          className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
        >
          + Create / Manage Events
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatedCard className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Volunteers</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold"><AnimatedCounter value={volunteers.length} /></div>
        </AnimatedCard>
        <AnimatedCard delay={0.05} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending Approvals</span>
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600"><AnimatedCounter value={pending.length} /></div>
        </AnimatedCard>
        <AnimatedCard delay={0.1} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Events</span>
            <Calendar className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold"><AnimatedCounter value={openEvents.length} /></div>
        </AnimatedCard>
        <AnimatedCard delay={0.15} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Outbox Alerts Sent</span>
            <Mail className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold"><AnimatedCounter value={outbox.length} /></div>
        </AnimatedCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Pending Volunteer Approvals</h2>
            <Link to="/admin/volunteers" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
              View Roster →
            </Link>
          </div>
          {pending.length === 0 ? (
            <p className="text-sm text-slate-500">All volunteer applications are reviewed.</p>
          ) : (
            <div className="space-y-3">
              {pending.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold">{v.full_name}</div>
                    <div className="text-slate-500">
                      {v.city} • {v.skills.join(", ") || "No skills listed"}
                    </div>
                  </div>
                  <button
                    onClick={() => handleQuickApprove(v.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold">Recent Notification Outbox (Email / Web Push)</h2>
          {outbox.length === 0 ? (
            <p className="text-sm text-slate-500">No outbox messages dispatched yet.</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {outbox.slice(0, 12).map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-teal-700 dark:text-teal-400">
                      {item.channel} • {item.delivery_status}
                    </span>
                    <span className="text-[11px] text-slate-400">{new Date(item.created_at).toLocaleString()}</span>
                  </div>
                  <div className="mt-0.5 font-medium">{item.subject}</div>
                  <div className="text-slate-500">To: {item.recipient}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-bold">Upcoming & Active Events</h2>
        <div className="overflow-x-auto">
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
                  <td className="py-2.5 pr-3 font-medium">
                    <Link to={`/events/${ev.id}`} className="hover:underline">
                      {ev.title}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3">{ev.cause}</td>
                  <td className="py-2.5 pr-3">{ev.city}</td>
                  <td className="py-2.5 pr-3">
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
