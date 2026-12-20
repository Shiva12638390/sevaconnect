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
import { CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst,
  pluralize
} from "../../lib/formatters";
import { EventItem, User } from "../../types";

function isUpcomingOrActiveEvent(ev: EventItem): boolean {
  if (ev.status === "completed" || ev.status === "cancelled" || ev.status === "draft") {
    return false;
  }
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs > Date.now();
}

export function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([
      apiFetch<{ items: EventItem[] }>("/events?assigned_only=true"),
      apiFetch<{ items: User[] }>("/volunteers")
    ])
      .then(([evRes, volRes]) => {
        setEvents(evRes.items);
        setVolunteers(volRes.items);
      })
      .catch((err) => {
        const message = err instanceof ApiError ? err.message : "Failed to load coordinator workspace.";
        setError(message);
        toast({ message, tone: "error" });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [toast]);

  const upcomingActiveEvents = useMemo(
    () =>
      events
        .filter(isUpcomingOrActiveEvent)
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()),
    [events]
  );

  const pastOrClosedCount = useMemo(
    () => events.length - upcomingActiveEvents.length,
    [events.length, upcomingActiveEvents.length]
  );

  const confirmedSlots = useMemo(
    () => upcomingActiveEvents.reduce((acc, ev) => acc + Number(ev.approved_count || 0), 0),
    [upcomingActiveEvents]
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
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                QR Scanner
              </Link>
              <Link
                to="/coordinator/events"
                className="btn-tactile inline-flex h-10 shrink-0 items-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Upcoming &amp; Active Events"
            value={upcomingActiveEvents.length}
            hint={
              pastOrClosedCount > 0
                ? `${pastOrClosedCount} completed/closed archived`
                : "Active & upcoming missions"
            }
            icon={<Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
            className="glass-card h-full p-4 sm:p-5"
          />
          <StatCard
            label="Assigned Event Volunteers"
            value={volunteers.length}
            hint="Unique roster across events"
            icon={<Users className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
            className="glass-card h-full p-4 sm:p-5"
          />
          <StatCard
            label="Confirmed Upcoming Slots"
            value={confirmedSlots}
            hint="Approved sign-ups on active events"
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
            className="glass-card h-full p-4 sm:p-5"
          />
        </div>

        <section className="glass-card min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-6 pb-4">
            <CardTitle className="text-base">Upcoming &amp; Active Assigned Events</CardTitle>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-teal-400"
            >
              <Clock className="h-3.5 w-3.5" />
              Review Attendance
            </Link>
          </CardHeader>
          <CardContent className="p-6 pt-0">
            {loading ? (
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            ) : upcomingActiveEvents.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="No upcoming or active assigned events"
                description="Completed or cancelled events are archived under Manage Assigned Events. Ask an admin to assign upcoming events."
              />
            ) : (
              <StaggerList className="grid min-w-0 gap-4 md:grid-cols-2">
                {upcomingActiveEvents.map((ev) => {
                  const subline = `${ev.city} · ${formatIndianNumber(ev.approved_count)}/${formatIndianNumber(ev.volunteers_needed)} ${pluralize(ev.volunteers_needed, "volunteer")}`;
                  return (
                    <StaggerItem key={ev.id} className="min-w-0">
                      <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200/80 bg-white/60 p-4 text-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-teal-700">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <CauseBadge cause={ev.cause} size="sm" />
                            <StatusBadge value={ev.status} />
                          </div>
                          <Link
                            to={`/events/${ev.id}`}
                            title={ev.title}
                            className="block min-w-0 truncate text-sm font-bold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                          >
                            {ev.title}
                          </Link>
                          <div
                            title={subline}
                            className="truncate text-slate-600 dark:text-slate-300"
                          >
                            {subline}
                          </div>
                          <div className="space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <div title={`${formatIndianTimeRange(ev.start_at, ev.end_at)} IST`} className="truncate">
                              {formatIndianTimeRange(ev.start_at, ev.end_at)} IST
                            </div>
                            <div title={formatRelativeIst(ev.start_at)} className="truncate font-medium text-teal-700 dark:text-teal-400">
                              {formatRelativeIst(ev.start_at)}
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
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
                            Shifts &amp; Roster →
                          </Link>
                        </div>
                      </div>
                    </StaggerItem>
                  );
                })}
              </StaggerList>
            )}
          </CardContent>
        </section>
      </div>
    </PageTransition>
  );
}
