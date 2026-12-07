import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, CheckCircle2, Clock, QrCode, Users } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDateTime, formatIndianNumber, pluralize } from "../../lib/formatters";
import { EventItem, User } from "../../types";

export function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<{ items: EventItem[] }>("/events?assigned_only=true"),
      apiFetch<{ items: User[] }>("/volunteers")
    ])
      .then(([evRes, volRes]) => {
        setEvents(evRes.items);
        setVolunteers(volRes.items);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Failed to load coordinator workspace.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const confirmedSlots = useMemo(
    () => events.reduce((acc, ev) => acc + Number(ev.approved_count || 0), 0),
    [events]
  );

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Field Operations"
          title="Coordinator Workspace"
          subtitle={`Signed in as ${user?.full_name || "Coordinator"} · Scoped strictly to your assigned events.`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/scanner"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                QR Scanner
              </Link>
              <Link
                to="/coordinator/events"
                className="btn-tactile inline-flex h-10 shrink-0 items-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800"
              >
                Manage Assigned Events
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

        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          <StatCard
            label="Assigned Events"
            value={events.length}
            hint="Active & upcoming missions"
            icon={<Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
          />
          <StatCard
            label="Assigned Event Volunteers"
            value={volunteers.length}
            hint="Unique roster across events"
            icon={<Users className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
          />
          <StatCard
            label="Confirmed Slots"
            value={confirmedSlots}
            hint="Approved sign-ups across events"
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
          />
        </div>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
            <CardTitle className="text-base">Your Assigned Events</CardTitle>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              <Clock className="h-3.5 w-3.5" />
              Review Attendance
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            ) : events.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="No assigned events yet"
                description="When an NGO administrator assigns you as coordinator to an event, it will appear here."
              />
            ) : (
              <StaggerList className="grid min-w-0 gap-3 md:grid-cols-2">
                {events.map((ev) => {
                  const subline = `${ev.city} · ${formatIndianNumber(ev.approved_count)}/${formatIndianNumber(ev.volunteers_needed)} ${pluralize(ev.volunteers_needed, "volunteer")}`;
                  return (
                    <StaggerItem key={ev.id} className="min-w-0">
                      <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-teal-700">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <CauseBadge cause={ev.cause} size="sm" />
                            <StatusBadge value={ev.status} />
                          </div>
                          <Link
                            to={`/events/${ev.id}`}
                            title={ev.title}
                            className="block min-w-0 text-sm font-bold text-slate-900 line-clamp-2 [overflow-wrap:anywhere] hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                          >
                            {ev.title}
                          </Link>
                          <div title={subline} className="truncate text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                            {subline}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Starts {formatIndianDateTime(ev.start_at)}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                          <Link
                            to={`/events/${ev.id}`}
                            className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
                          >
                            Event Brief
                          </Link>
                          <Link
                            to="/coordinator/events"
                            className="font-semibold text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
                          >
                            Shifts &amp; Roster -&gt;
                          </Link>
                        </div>
                      </div>
                    </StaggerItem>
                  );
                })}
              </StaggerList>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
