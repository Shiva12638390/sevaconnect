import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Users } from "lucide-react";
import { apiFetch } from "../../api/client";
import { AnimatedCard, AnimatedCounter } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { EventItem, User } from "../../types";

export function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [volunteers, setVolunteers] = useState<User[]>([]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ items: EventItem[] }>("/events?assigned_only=true"),
      apiFetch<{ items: User[] }>("/volunteers")
    ]).then(([evRes, volRes]) => {
      setEvents(evRes.items);
      setVolunteers(volRes.items);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Coordinator Workspace</h1>
          <p className="text-xs text-slate-500">
            Signed in as {user?.full_name} • Scoped strictly to your assigned events.
          </p>
        </div>
        <Link to="/coordinator/events" className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white">
          Manage Assigned Events
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <AnimatedCard className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Assigned Events</span>
            <Calendar className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold"><AnimatedCounter value={events.length} /></div>
        </AnimatedCard>
        <AnimatedCard delay={0.05} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Assigned Event Volunteers</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold"><AnimatedCounter value={volunteers.length} /></div>
        </AnimatedCard>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-bold">Your Assigned Events</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {events.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <div className="flex items-start justify-between">
                <Link to={`/events/${ev.id}`} className="text-sm font-semibold hover:underline">
                  {ev.title}
                </Link>
                <StatusBadge value={ev.status} />
              </div>
              <div className="mt-1 text-slate-500">
                {ev.city} • {ev.approved_count}/{ev.volunteers_needed} volunteers
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
