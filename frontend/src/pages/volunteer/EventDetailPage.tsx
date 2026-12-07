import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  Users
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { EventChatPanel } from "../../components/chat/EventChatPanel";
import { EventFeedbackPanel } from "../../components/events/EventFeedbackPanel";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { ConfirmDialog } from "../../components/shared/ConfirmDialog";
import { EmptyState } from "../../components/shared/EmptyState";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianNumber, formatIndianTimeRange } from "../../lib/formatters";
import { ApplicationItem, EventItem, ShiftItem } from "../../types";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { user } = useAuth();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [myApp, setMyApp] = useState<ApplicationItem | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);
  const [shiftingId, setShiftingId] = useState<string | null>(null);

  const loadAll = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [ev, sh] = await Promise.all([
        apiFetch<EventItem>(`/events/${id}`),
        apiFetch<{ items: ShiftItem[] }>(`/events/${id}/shifts`)
      ]);
      setEvent(ev);
      setShifts(sh.items);

      if (user?.role === "volunteer") {
        const myApps = await apiFetch<{ items: ApplicationItem[] }>("/applications/me");
        const found = myApps.items.find((a) => a.event_id === id && a.status !== "withdrawn") || null;
        setMyApp(found);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load event.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [id, user?.id]);

  const handleApply = async () => {
    if (!id) return;
    setError("");
    setMessage("");
    setApplying(true);
    try {
      const res = await apiFetch<ApplicationItem>(`/events/${id}/apply`, {
        method: "POST",
        body: JSON.stringify({ note: note.trim() })
      });
      setMyApp(res);
      setNote("");
      setMessage("Application submitted! An Admin or Coordinator will review it shortly.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit application.");
    } finally {
      setApplying(false);
    }
  };

  const handleWithdraw = async () => {
    if (!myApp) return;
    setError("");
    setMessage("");
    setWithdrawing(true);
    try {
      await apiFetch(`/applications/${myApp.id}`, { method: "DELETE" });
      setMyApp(null);
      setConfirmWithdrawOpen(false);
      setMessage("Application withdrawn.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to withdraw.");
    } finally {
      setWithdrawing(false);
    }
  };

  const handleShiftToggle = async (shift: ShiftItem) => {
    setError("");
    setMessage("");
    setShiftingId(shift.id);
    try {
      const method = shift.is_signed_up ? "DELETE" : "POST";
      await apiFetch(`/shifts/${shift.id}/signup`, { method });
      setMessage(shift.is_signed_up ? "Removed from shift." : `Signed up for '${shift.title}'.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Shift action failed.");
    } finally {
      setShiftingId(null);
    }
  };

  if (loading && !event) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (!event) {
    return (
      <EmptyState
        icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
        title="Unable to load event"
        description={error || "The requested event could not be found."}
        action={
          <Link
            to="/events"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Events
          </Link>
        }
      />
    );
  }

  const locationSummary = `${event.address}, ${event.city}${event.pincode ? ` (${event.pincode})` : ""}`;

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Volunteer Opportunities
          </Link>
        </div>

        {/* Hero Summary Card */}
        <Card className="overflow-hidden">
          <CardContent className="p-5 sm:p-6">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CauseBadge cause={event.cause} />
                  <StatusBadge value={event.status} />
                </div>

                <h1
                  title={event.title}
                  className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [overflow-wrap:anywhere] dark:text-slate-100"
                >
                  {event.title}
                </h1>

                <div className="flex min-w-0 flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <span
                    title={locationSummary}
                    className="inline-flex min-w-0 max-w-full items-center gap-1.5 [overflow-wrap:anywhere]"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    <span className="truncate">{locationSummary}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {formatIndianTimeRange(event.start_at, event.end_at)}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <Users className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    {formatIndianNumber(event.open_spots)} / {formatIndianNumber(event.volunteers_needed)} spots open
                  </span>
                </div>
              </div>

              {event.lat !== null && event.lng !== null && (
                <a
                  href={buildDirectionsUrl(event.lat, event.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Navigation className="h-3.5 w-3.5" /> {t("nearby.getDirections")}
                </a>
              )}
            </div>

            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">
              {event.description}
            </p>

            {event.required_skills.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {event.required_skills.map((s) => (
                  <span
                    key={s}
                    className="max-w-full truncate rounded-full bg-teal-50 px-3 py-1 text-xs font-medium capitalize text-teal-800 dark:bg-teal-900/40 dark:text-teal-300"
                  >
                    {s.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 flex min-w-0 items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{error}</span>
              </div>
            )}
            {message && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 [overflow-wrap:anywhere] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                {message}
              </div>
            )}

            {user?.role === "volunteer" && (
              <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                {myApp ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-slate-700 dark:text-slate-200">Application Status:</span>
                      <StatusBadge value={myApp.status} />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                      onClick={() => setConfirmWithdrawOpen(true)}
                    >
                      {t("events.withdraw")}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                      <Input
                        value={note}
                        maxLength={300}
                        onChange={(e) => setNote(e.target.value.slice(0, 300))}
                        placeholder="Optional note about your skills or availability..."
                        className="min-w-0 flex-1"
                      />
                      <Button
                        type="button"
                        onClick={handleApply}
                        loading={applying}
                        disabled={event.status !== "open"}
                        className="shrink-0"
                      >
                        {t("events.apply")}
                      </Button>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Optional application note</span>
                      <span className="tabular-nums">{note.length} / 300</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Shifts Section */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {t("events.shiftsTitle")}
            </CardTitle>
            {user?.role === "volunteer" && myApp?.status !== "approved" && (
              <CardDescription className="text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">
                {t("events.shiftApprovedHint")}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {shifts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No time shifts have been published for this event yet.
              </p>
            ) : (
              <StaggerList className="grid min-w-0 gap-3 sm:grid-cols-2">
                {shifts.map((sh) => (
                  <StaggerItem key={sh.id} className="min-w-0">
                    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div
                            title={sh.title}
                            className="min-w-0 flex-1 text-sm font-semibold text-slate-900 line-clamp-2 [overflow-wrap:anywhere] dark:text-slate-100"
                          >
                            {sh.title}
                          </div>
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                            {formatIndianNumber(sh.assigned_count)}/{formatIndianNumber(sh.capacity)} filled
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                          {formatIndianTimeRange(sh.start_at, sh.end_at)}
                        </div>
                        {sh.description && (
                          <p className="mt-2 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                            {sh.description}
                          </p>
                        )}
                      </div>
                      {user?.role === "volunteer" && (
                        <div className="mt-3 pt-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={sh.is_signed_up ? "outline" : "default"}
                            loading={shiftingId === sh.id}
                            disabled={myApp?.status !== "approved" || (!sh.is_signed_up && sh.open_spots <= 0)}
                            onClick={() => handleShiftToggle(sh)}
                            className={
                              sh.is_signed_up
                                ? "border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                : undefined
                            }
                          >
                            {sh.is_signed_up ? t("events.leaveShift") : t("events.signUpShift")}
                          </Button>
                        </div>
                      )}
                    </div>
                  </StaggerItem>
                ))}
              </StaggerList>
            )}
          </CardContent>
        </Card>

        {event.lat !== null && event.lng !== null && (
          <Card className="overflow-hidden p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Event Location Map</h2>
            <NearbyMap
              origin={{ lat: event.lat, lng: event.lng, label: event.title }}
              radiusKm={2}
              events={[event]}
              heightClass="h-64"
            />
          </Card>
        )}

        <EventFeedbackPanel
          eventId={event.id}
          canVolunteerRate={user?.role === "volunteer" && (myApp?.status === "approved" || event.status === "completed")}
        />

        <EventChatPanel eventId={event.id} />

        <ConfirmDialog
          open={confirmWithdrawOpen}
          title="Withdraw application?"
          description={`Are you sure you want to withdraw your application from "${event.title}"? You may lose any assigned shift spots.`}
          confirmLabel={t("events.withdraw")}
          destructive
          loading={withdrawing}
          onConfirm={handleWithdraw}
          onCancel={() => setConfirmWithdrawOpen(false)}
        />
      </div>
    </PageTransition>
  );
}
