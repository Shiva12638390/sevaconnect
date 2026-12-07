import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Hourglass,
  LogIn,
  LogOut,
  Printer,
  QrCode,
  SlidersHorizontal,
  UserCheck
} from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDateTime, formatIndianTime } from "../../lib/formatters";
import { VALIDATION_LIMITS, validateManualHoursRequestForm } from "../../lib/validation";
import { ApplicationItem, EventItem, User } from "../../types";

function toLocalDatetimeValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface AttendanceItem {
  id: string;
  event_id: string;
  volunteer_id: string;
  check_in_at: string;
  check_out_at: string | null;
  duration_hours: number;
  method: string;
  approval_status: string;
  notes: string;
  event?: { id: string; title: string; city: string };
  volunteer?: { id: string; full_name: string; email: string };
}

interface ManualFormErrors {
  eventId?: string;
  volunteerId?: string;
  checkIn?: string;
  checkOut?: string;
  notes?: string;
}

interface RosterVolunteer {
  id: string;
  full_name: string;
  email: string;
  enrolled: boolean;
}

const MAX_MANUAL_DURATION_HOURS = VALIDATION_LIMITS.manualDurationMaxHours;
const MAX_NOTES_LENGTH = VALIDATION_LIMITS.manualNotesMax;

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "pending", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "adjusted", label: "Adjusted" },
  { value: "rejected", label: "Rejected" }
];

export function AttendancePage() {
  const { user, refreshUser } = useAuth();
  const { t } = useTranslation();
  const isStaff = user?.role === "admin" || user?.role === "coordinator";

  const [items, setItems] = useState<AttendanceItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Volunteer & staff manual hours form
  const [evId, setEvId] = useState("");
  const [staffEventId, setStaffEventId] = useState("");
  const [staffRoster, setStaffRoster] = useState<RosterVolunteer[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [staffVolId, setStaffVolId] = useState("");
  const [showStaffManualForm, setShowStaffManualForm] = useState(false);
  const [markingVolId, setMarkingVolId] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [notes, setNotes] = useState("");
  const [formErrors, setFormErrors] = useState<ManualFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  // Staff review & inline adjustment state
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [adjustHoursInput, setAdjustHoursInput] = useState("");
  const [adjustError, setAdjustError] = useState("");

  const loadStaffRoster = async (eventId: string) => {
    if (!isStaff || !eventId) {
      setStaffRoster([]);
      setStaffVolId("");
      return;
    }
    setLoadingRoster(true);
    try {
      const appPromise = apiFetch<{ items: ApplicationItem[] }>(`/events/${eventId}/applications`);
      const volPromise =
        user?.role === "admin"
          ? apiFetch<{ items: User[] }>("/volunteers?role=volunteer&status=approved")
          : Promise.resolve<{ items: User[] }>({ items: [] });
      const [appRes, volRes] = await Promise.all([appPromise, volPromise]);

      const merged = new Map<string, RosterVolunteer>();
      for (const app of appRes.items) {
        if (app.status !== "approved") continue;
        merged.set(app.volunteer_id, {
          id: app.volunteer_id,
          full_name: app.volunteer?.full_name || app.volunteer?.email || app.volunteer_id,
          email: app.volunteer?.email || "",
          enrolled: true
        });
      }
      for (const vol of volRes.items) {
        if (!merged.has(vol.id)) {
          merged.set(vol.id, {
            id: vol.id,
            full_name: vol.full_name || vol.email,
            email: vol.email,
            enrolled: false
          });
        }
      }
      const nextList = Array.from(merged.values());
      setStaffRoster(nextList);
      setStaffVolId((prev) => (prev && nextList.some((v) => v.id === prev) ? prev : nextList[0]?.id || ""));
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Unable to load event volunteer roster.");
    } finally {
      setLoadingRoster(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      if (isStaff) {
        const queryStatus = statusFilter === "all" ? "" : statusFilter;
        const params = queryStatus ? `?approval_status=${encodeURIComponent(queryStatus)}` : "";
        const evQuery = user?.role === "admin" ? "/events" : "/events?assigned_only=true";
        const [res, evRes] = await Promise.all([
          apiFetch<{ items: AttendanceItem[] }>(`/attendance${params}`),
          apiFetch<{ items: EventItem[] }>(evQuery)
        ]);
        setItems(res.items);
        setEvents(evRes.items);
        const chosenEv =
          staffEventId && evRes.items.some((e) => e.id === staffEventId)
            ? staffEventId
            : evRes.items[0]?.id || "";
        setStaffEventId(chosenEv);
        if (chosenEv) {
          await loadStaffRoster(chosenEv);
        } else {
          setStaffRoster([]);
          setStaffVolId("");
        }
      } else {
        const [attRes, evRes] = await Promise.all([
          apiFetch<{ items: AttendanceItem[] }>("/attendance/me"),
          apiFetch<{ items: EventItem[] }>("/events")
        ]);
        setItems(attRes.items);
        setEvents(evRes.items);
        setEvId((prev) => prev || evRes.items[0]?.id || "");
      }
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, user?.role]);

  useEffect(() => {
    if (isStaff && staffEventId) {
      loadStaffRoster(staffEventId);
    }
  }, [staffEventId]);

  const eventOptions = useMemo(
    () => events.map((ev) => ({ value: ev.id, label: `${ev.title} (${ev.city})` })),
    [events]
  );

  const staffVolunteerOptions = useMemo(
    () =>
      staffRoster.map((v) => ({
        value: v.id,
        label: v.enrolled ? `${v.full_name} (Enrolled)` : `${v.full_name} (${v.email})`
      })),
    [staffRoster]
  );

  const openSessionByVolEvent = useMemo(() => {
    const map = new Map<string, AttendanceItem>();
    for (const att of items) {
      if (!att.check_out_at) {
        map.set(`${att.event_id}:${att.volunteer_id}`, att);
      }
    }
    return map;
  }, [items]);

  const handleStaffMark = async (
    eventId: string,
    volunteerId: string,
    action: "checkin" | "checkout" | "present"
  ) => {
    setErr("");
    setMsg("");
    setMarkingVolId(volunteerId);
    try {
      const res = await apiFetch<{ message: string }>("/attendance/staff-mark", {
        method: "POST",
        body: JSON.stringify({
          event_id: eventId,
          volunteer_id: volunteerId,
          action,
          auto_approve: action !== "checkin"
        })
      });
      setMsg(res.message);
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to update attendance.");
    } finally {
      setMarkingVolId(null);
    }
  };

  const summaryStats = useMemo(() => {
    let approvedCount = 0;
    let pendingCount = 0;
    let totalHours = 0;
    for (const item of items) {
      if (item.approval_status === "approved" || item.approval_status === "adjusted") {
        approvedCount += 1;
      }
      if (item.approval_status === "pending") {
        pendingCount += 1;
      }
      totalHours += Number(item.duration_hours || 0);
    }
    return {
      approvedCount,
      pendingCount,
      totalHours: Number(totalHours.toFixed(1))
    };
  }, [items]);

  const estimatedDuration = useMemo(() => {
    if (!checkIn || !checkOut) return null;
    const startMs = new Date(checkIn).getTime();
    const endMs = new Date(checkOut).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
    return Number(((endMs - startMs) / (1000 * 60 * 60)).toFixed(2));
  }, [checkIn, checkOut]);

  const submitReview = async (
    attId: string,
    approval_status: "approved" | "adjusted" | "rejected",
    adjusted_hours?: number
  ) => {
    setErr("");
    setMsg("");
    setReviewingId(attId);
    try {
      await apiFetch(`/attendance/${attId}/approve`, {
        method: "PATCH",
        body: JSON.stringify({ approval_status, adjusted_hours })
      });
      setMsg(`Attendance marked as ${approval_status}.`);
      setAdjustingId(null);
      setAdjustHoursInput("");
      setAdjustError("");
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to update attendance.");
    } finally {
      setReviewingId(null);
    }
  };

  const openAdjustEditor = (att: AttendanceItem) => {
    setAdjustingId(att.id);
    setAdjustHoursInput(String(att.duration_hours));
    setAdjustError("");
  };

  const handleSaveAdjustedHours = async (attId: string) => {
    const parsed = Number(adjustHoursInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_MANUAL_DURATION_HOURS) {
      setAdjustError(`Enter verified hours between 0.1 and ${MAX_MANUAL_DURATION_HOURS}.`);
      return;
    }
    setAdjustError("");
    await submitReview(attId, "adjusted", Number(parsed.toFixed(2)));
  };

  const validateManualForm = (targetEventId: string, requireVolunteer = false): ManualFormErrors => {
    const check = validateManualHoursRequestForm({
      eventId: targetEventId,
      volunteerId: staffVolId,
      isStaff: requireVolunteer,
      checkIn,
      checkOut,
      notes
    });
    return check.errors as ManualFormErrors;
  };

  const validateSingleManualField = (field: keyof ManualFormErrors, targetEventId: string, requireVolunteer: boolean) => {
    const all = validateManualForm(targetEventId, requireVolunteer);
    setFormErrors((prev) => ({ ...prev, [field]: all[field] }));
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const activeEventId = isStaff ? staffEventId : evId;
    const errors = validateManualForm(activeEventId, isStaff);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await apiFetch("/attendance/manual", {
        method: "POST",
        body: JSON.stringify({
          event_id: activeEventId,
          volunteer_id: isStaff ? staffVolId : undefined,
          check_in_at: new Date(checkIn).toISOString(),
          check_out_at: new Date(checkOut).toISOString(),
          notes: notes.trim(),
          auto_approve: isStaff
        })
      });
      setMsg(
        isStaff
          ? "Attendance logged and approved for volunteer."
          : "Manual attendance request submitted for approval."
      );
      setCheckIn("");
      setCheckOut("");
      setNotes("");
      setFormErrors({});
      if (!isStaff) {
        await refreshUser();
      }
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          eyebrow={isStaff ? "Attendance Operations" : "Service Ledger"}
          title={isStaff ? t("pages.attendanceStaffTitle") : t("pages.attendanceVolunteerTitle")}
          subtitle={
            isStaff
              ? "Review QR check-ins and manual hour submissions. Approved hours count toward volunteer records."
              : "Track verified field hours, log coordinator-confirmed manual sessions, and download service certificates."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isStaff && (
                <Link
                  to="/scanner"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  QR Scanner
                </Link>
              )}
              {!isStaff && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => downloadAuthenticatedFile("/reports/volunteers/me/hours.pdf", "my-service-hours.pdf")}
                >
                  <Download className="h-4 w-4" />
                  Hours Record PDF
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="no-print"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                Print
              </Button>
            </div>
          }
        />

        {/* KPI Summary Strip */}
        <div className="grid gap-4 sm:grid-cols-3">
          {isStaff ? (
            <>
              <StatCard
                label="Loaded Records"
                value={items.length}
                hint="Matching current status filter"
                icon={<Clock className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
                tone="slate"
              />
              <StatCard
                label="Pending Approvals"
                value={summaryStats.pendingCount}
                hint="Awaiting coordinator review"
                icon={<Hourglass className="h-4 w-4 text-ember-600 dark:text-ember-400" />}
                tone="ember"
                delay={0.05}
              />
              <StatCard
                label="Submitted Hours"
                value={summaryStats.totalHours}
                decimals={1}
                suffix=" hrs"
                hint="Total duration across records"
                icon={<CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
                tone="teal"
                delay={0.1}
              />
            </>
          ) : (
            <>
              <StatCard
                label="Verified Hours"
                value={Number((user?.total_verified_hours ?? 0).toFixed(1))}
                decimals={1}
                suffix=" hrs"
                hint="Officially approved hours"
                icon={<Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
                tone="teal"
              />
              <StatCard
                label="Approved Sessions"
                value={summaryStats.approvedCount}
                hint="Eligible for certificates"
                icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                tone="emerald"
                delay={0.05}
              />
              <StatCard
                label="Pending Review"
                value={summaryStats.pendingCount}
                hint="Awaiting coordinator sign-off"
                icon={<Hourglass className="h-4 w-4 text-ember-600 dark:text-ember-400" />}
                tone="ember"
                delay={0.1}
              />
            </>
          )}
        </div>

        {msg && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {msg}
          </div>
        )}
        {err && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {err}
          </div>
        )}

        {/* Staff Roll-Call & Take Attendance Workspace */}
        {isStaff && (
          <Card className="no-print">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Take Attendance (Roll Call &amp; Manual Entry)
                </CardTitle>
                <CardDescription>
                  Select an event to check enrolled volunteers in/out live, mark attendance present, or enter custom check-in and check-out times.
                </CardDescription>
              </div>
              {staffRoster.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowStaffManualForm((v) => !v)}
                >
                  {showStaffManualForm ? "Hide Custom Time Form" : "Custom Time Entry"}
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {events.length === 0 ? (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  {user?.role === "coordinator"
                    ? "No events are assigned to your Coordinator account yet. Ask an Admin to assign you under Admin -> Manage Events -> Assigned Coordinators."
                    : "No events found yet. Create an event under Manage Events first."}
                </div>
              ) : (
                <>
                  <div className="max-w-md space-y-1.5">
                    <Label htmlFor="staff-attendance-event">Select Event</Label>
                    <Select
                      value={staffEventId}
                      items={eventOptions}
                      onValueChange={(value) => {
                        if (value !== null) setStaffEventId(value);
                      }}
                    >
                      <SelectTrigger id="staff-attendance-event" aria-label="Select event to take attendance">
                        <SelectValue placeholder="Choose event" />
                      </SelectTrigger>
                      <SelectContent>
                        {events.map((ev) => (
                          <SelectItem key={ev.id} value={ev.id}>
                            {ev.title} ({ev.city})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {loadingRoster ? (
                    <Skeleton className="h-20 w-full rounded-xl" />
                  ) : staffRoster.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                      No approved volunteers enrolled for this event yet. Approve volunteer applications under{" "}
                      <Link
                        to={user?.role === "admin" ? "/admin/events" : "/coordinator/events"}
                        className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
                      >
                        Manage Events
                      </Link>
                      , or scan walk-in Volunteer QR codes on{" "}
                      <Link to="/scanner" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
                        QR Scanner
                      </Link>
                      .
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {staffRoster.map((vol) => {
                        const openAtt = openSessionByVolEvent.get(`${staffEventId}:${vol.id}`);
                        const isBusy = markingVolId === vol.id;
                        return (
                          <div
                            key={vol.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {vol.full_name}
                                </span>
                                {vol.enrolled && <StatusBadge value="approved" />}
                                {openAtt && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                                    Checked in {formatIndianTime(openAtt.check_in_at)}
                                  </span>
                                )}
                              </div>
                              {vol.email && (
                                <p className="truncate text-slate-500 dark:text-slate-400">{vol.email}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {openAtt ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  className="bg-amber-800 text-white hover:bg-amber-900"
                                  onClick={() => handleStaffMark(staffEventId, vol.id, "checkout")}
                                >
                                  <LogOut className="h-3.5 w-3.5" />
                                  Check Out &amp; Approve
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isBusy}
                                    onClick={() => handleStaffMark(staffEventId, vol.id, "checkin")}
                                  >
                                    <LogIn className="h-3.5 w-3.5" />
                                    Check In
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isBusy}
                                    className="bg-emerald-700 text-white hover:bg-emerald-800"
                                    onClick={() => handleStaffMark(staffEventId, vol.id, "present")}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Mark Present
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {showStaffManualForm && staffRoster.length > 0 && (
                    <form onSubmit={handleManualSubmit} noValidate className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                      <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-manual-volunteer" requiredMark>
                            Volunteer
                          </Label>
                          <Select
                            value={staffVolId}
                            items={staffVolunteerOptions}
                            onValueChange={(value) => {
                              if (value !== null) {
                                setStaffVolId(value);
                                setFormErrors((prev) => ({ ...prev, volunteerId: undefined }));
                              }
                            }}
                          >
                            <SelectTrigger id="staff-manual-volunteer" aria-label="Select volunteer">
                              <SelectValue placeholder="Select volunteer" />
                            </SelectTrigger>
                            <SelectContent>
                              {staffRoster.map((v) => (
                                <SelectItem key={v.id} value={v.id}>
                                  {v.full_name} ({v.email})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {formErrors.volunteerId && (
                            <p className="text-xs text-rose-600 dark:text-rose-400">{formErrors.volunteerId}</p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-check-in" requiredMark>
                            Check-in Date &amp; Time
                          </Label>
                          <Input
                            id="staff-check-in"
                            type="datetime-local"
                            max={toLocalDatetimeValue(new Date())}
                            value={checkIn}
                            error={Boolean(formErrors.checkIn)}
                            className="font-mono text-xs"
                            onChange={(e) => {
                              setCheckIn(e.target.value);
                              setFormErrors((prev) => ({ ...prev, checkIn: undefined, checkOut: undefined }));
                            }}
                            onBlur={() => validateSingleManualField("checkIn", staffEventId, true)}
                          />
                          {formErrors.checkIn && (
                            <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.checkIn}</p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-check-out" requiredMark>
                            Check-out Date &amp; Time
                          </Label>
                          <Input
                            id="staff-check-out"
                            type="datetime-local"
                            max={toLocalDatetimeValue(new Date())}
                            value={checkOut}
                            error={Boolean(formErrors.checkOut)}
                            className="font-mono text-xs"
                            onChange={(e) => {
                              setCheckOut(e.target.value);
                              setFormErrors((prev) => ({ ...prev, checkOut: undefined }));
                            }}
                            onBlur={() => validateSingleManualField("checkOut", staffEventId, true)}
                          />
                          {formErrors.checkOut && (
                            <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.checkOut}</p>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="staff-notes">Field Notes (optional)</Label>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {notes.length}/{MAX_NOTES_LENGTH}
                          </span>
                        </div>
                        <Textarea
                          id="staff-notes"
                          rows={2}
                          maxLength={MAX_NOTES_LENGTH}
                          value={notes}
                          error={Boolean(formErrors.notes)}
                          onChange={(e) => {
                            setNotes(e.target.value);
                            setFormErrors((prev) => ({ ...prev, notes: undefined }));
                          }}
                          onBlur={() => validateSingleManualField("notes", staffEventId, true)}
                          placeholder="Verified attendance note..."
                        />
                        {formErrors.notes && (
                          <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.notes}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-500">
                          {estimatedDuration !== null
                            ? `Estimated duration: ${estimatedDuration} hrs (logged as Approved)`
                            : "Staff manual entries are marked Approved immediately."}
                        </span>
                        <Button type="submit" loading={submitting}>
                          Log &amp; Approve Hours
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Volunteer Manual Hours Form */}
        {!isStaff && (
          <Card className="no-print">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Submit Manual Hours Request
              </CardTitle>
              <CardDescription>
                Missed a QR scan? Submit your check-in and check-out times for coordinator verification (up to 48 hours per log).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleManualSubmit} noValidate className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="attendance-event" requiredMark>
                      Event
                    </Label>
                    <Select
                      value={evId}
                      items={eventOptions}
                      onValueChange={(value) => {
                        if (value !== null) {
                          setEvId(value);
                          setFormErrors((prev) => ({ ...prev, eventId: undefined }));
                        }
                      }}
                    >
                      <SelectTrigger id="attendance-event" aria-label="Event" disabled={events.length === 0}>
                        <SelectValue placeholder={events.length === 0 ? "No events available" : "Select an event"} />
                      </SelectTrigger>
                      <SelectContent>
                        {events.map((ev) => (
                          <SelectItem key={ev.id} value={ev.id}>
                            {ev.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {formErrors.eventId && <p className="text-xs text-rose-600 dark:text-rose-400">{formErrors.eventId}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="attendance-check-in" requiredMark>
                      Check-in Date &amp; Time
                    </Label>
                    <Input
                      id="attendance-check-in"
                      type="datetime-local"
                      max={toLocalDatetimeValue(new Date())}
                      value={checkIn}
                      error={Boolean(formErrors.checkIn)}
                      className="font-mono text-xs"
                      onChange={(e) => {
                        setCheckIn(e.target.value);
                        setFormErrors((prev) => ({ ...prev, checkIn: undefined, checkOut: undefined }));
                      }}
                      onBlur={() => validateSingleManualField("checkIn", evId, false)}
                    />
                    {formErrors.checkIn && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.checkIn}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="attendance-check-out" requiredMark>
                      Check-out Date &amp; Time
                    </Label>
                    <Input
                      id="attendance-check-out"
                      type="datetime-local"
                      max={toLocalDatetimeValue(new Date())}
                      value={checkOut}
                      error={Boolean(formErrors.checkOut)}
                      className="font-mono text-xs"
                      onChange={(e) => {
                        setCheckOut(e.target.value);
                        setFormErrors((prev) => ({ ...prev, checkOut: undefined }));
                      }}
                      onBlur={() => validateSingleManualField("checkOut", evId, false)}
                    />
                    {formErrors.checkOut && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.checkOut}</p>}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="attendance-notes">Field Notes (optional)</Label>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {notes.length}/{MAX_NOTES_LENGTH}
                    </span>
                  </div>
                  <Textarea
                    id="attendance-notes"
                    rows={2}
                    maxLength={MAX_NOTES_LENGTH}
                    value={notes}
                    error={Boolean(formErrors.notes)}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      setFormErrors((prev) => ({ ...prev, notes: undefined }));
                    }}
                    onBlur={() => validateSingleManualField("notes", evId, false)}
                    placeholder="Notes (e.g. Coordinator confirmed registration desk duty)"
                  />
                  {formErrors.notes && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formErrors.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {estimatedDuration !== null ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 font-medium text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                        <Clock className="h-3.5 w-3.5" />
                        Estimated duration: {estimatedDuration} hrs
                      </span>
                    ) : (
                      "Check-out must be after check-in (max 48 hours, past/current dates only)."
                    )}
                  </div>
                  <Button type="submit" loading={submitting} disabled={events.length === 0}>
                    Submit Hours Request
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Filter bar for staff */}
        {isStaff && (
          <Card className="no-print">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Filter className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Filter submissions by review status
              </div>
              <div className="w-full sm:w-56">
                <Select
                  value={statusFilter}
                  items={STATUS_FILTER_OPTIONS}
                  onValueChange={(value) => {
                    if (value !== null) setStatusFilter(value);
                  }}
                >
                  <SelectTrigger aria-label="Filter attendance by status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_FILTER_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loading, Empty, or Responsive Ledger */}
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title={isStaff ? "No attendance submissions match" : "No service hours recorded yet"}
            description={
              isStaff
                ? "Try switching the status filter above or check back after coordinators scan event check-ins."
                : "Your QR check-ins and approved manual hour requests will appear here once recorded."
            }
          />
        ) : (
          <>
            {/* Mobile Card Ledger (<768px) */}
            <StaggerList className="space-y-3 md:hidden">
              {items.map((att) => {
                const isAdjusting = adjustingId === att.id;
                const isRowBusy = reviewingId === att.id;
                const isEligibleForCert =
                  !isStaff && (att.approval_status === "approved" || att.approval_status === "adjusted");

                return (
                  <StaggerItem key={att.id}>
                    <Card>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {isStaff && (
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {att.volunteer?.full_name || att.volunteer_id}
                              </p>
                            )}
                            <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-200">
                              {att.event?.title || att.event_id}
                            </p>
                            {isStaff && att.volunteer?.email && (
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {att.volunteer.email}
                              </p>
                            )}
                          </div>
                          <StatusBadge value={att.approval_status} />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/70">
                          <span className="font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                            {att.method.replace(/_/g, " ")}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {att.duration_hours} hrs
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {formatIndianDateTime(att.check_in_at)}
                          {att.check_out_at ? ` -> ${formatIndianTime(att.check_out_at)}` : " (Active)"}
                        </p>

                        {att.notes && (
                          <p className="break-words text-xs text-slate-500 dark:text-slate-400">
                            {att.notes}
                          </p>
                        )}

                        {isEligibleForCert && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() =>
                              downloadAuthenticatedFile(
                                `/reports/volunteers/me/certificate/${att.event_id}.pdf`,
                                `certificate-${att.event_id}.pdf`
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                            Certificate PDF
                          </Button>
                        )}

                        {isStaff && (
                          <div className="no-print space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <div className="flex flex-wrap gap-2">
                              {!att.check_out_at && (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={markingVolId === att.volunteer_id}
                                  className="flex-1 bg-amber-800 text-white hover:bg-amber-900"
                                  onClick={() => handleStaffMark(att.event_id, att.volunteer_id, "checkout")}
                                >
                                  <LogOut className="h-3.5 w-3.5" />
                                  Check Out
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                disabled={isRowBusy}
                                className="flex-1 bg-emerald-700 text-white hover:bg-emerald-800"
                                onClick={() => submitReview(att.id, "approved")}
                              >
                                Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isRowBusy}
                                className="flex-1"
                                onClick={() => openAdjustEditor(att)}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Adjust
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={isRowBusy}
                                className="flex-1"
                                onClick={() => submitReview(att.id, "rejected")}
                              >
                                Reject
                              </Button>
                            </div>

                            {isAdjusting && (
                              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                                <Label htmlFor={`adjust-mobile-${att.id}`} className="text-xs">
                                  Adjusted verified hours
                                </Label>
                                <div className="flex items-center gap-2">
                                  <Input
                                    id={`adjust-mobile-${att.id}`}
                                    type="number"
                                    step="0.25"
                                    min="0.1"
                                    max={MAX_MANUAL_DURATION_HOURS}
                                    value={adjustHoursInput}
                                    error={Boolean(adjustError)}
                                    onChange={(e) => {
                                      setAdjustHoursInput(e.target.value);
                                      setAdjustError("");
                                    }}
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    loading={isRowBusy}
                                    onClick={() => handleSaveAdjustedHours(att.id)}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setAdjustingId(null);
                                      setAdjustError("");
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                                {adjustError && <p className="text-xs text-rose-600 dark:text-rose-400">{adjustError}</p>}
                              </div>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </StaggerItem>
                );
              })}
            </StaggerList>

            {/* Desktop Tabular Ledger (>=768px) */}
            <Card className="hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <tr>
                      {isStaff && <th className="p-3.5 font-semibold">Volunteer</th>}
                      <th className="p-3.5 font-semibold">Event &amp; Notes</th>
                      <th className="p-3.5 font-semibold">Method &amp; Time</th>
                      <th className="p-3.5 font-semibold">Hours</th>
                      <th className="p-3.5 font-semibold">Approval</th>
                      {isStaff && <th className="no-print p-3.5 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((att) => {
                      const isAdjusting = adjustingId === att.id;
                      const isRowBusy = reviewingId === att.id;
                      return (
                        <React.Fragment key={att.id}>
                          <tr className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                            {isStaff && (
                              <td className="max-w-[200px] p-3.5 align-top">
                                <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {att.volunteer?.full_name || att.volunteer_id}
                                </div>
                                <div className="truncate text-slate-500 dark:text-slate-400">
                                  {att.volunteer?.email}
                                </div>
                              </td>
                            )}
                            <td className="max-w-[280px] p-3.5 align-top">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {att.event?.title || att.event_id}
                              </div>
                              {att.notes && (
                                <div className="mt-0.5 break-words text-slate-500 dark:text-slate-400">
                                  {att.notes}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap p-3.5 align-top">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                                {att.method.replace(/_/g, " ")}
                              </div>
                              <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                                {formatIndianDateTime(att.check_in_at)}
                                {att.check_out_at ? ` -> ${formatIndianTime(att.check_out_at)}` : " (Active)"}
                              </div>
                            </td>
                            <td className="whitespace-nowrap p-3.5 align-top font-bold text-slate-900 dark:text-slate-100">
                              {att.duration_hours} hrs
                            </td>
                            <td className="p-3.5 align-top">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge value={att.approval_status} />
                                {!isStaff &&
                                  (att.approval_status === "approved" || att.approval_status === "adjusted") && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        downloadAuthenticatedFile(
                                          `/reports/volunteers/me/certificate/${att.event_id}.pdf`,
                                          `certificate-${att.event_id}.pdf`
                                        )
                                      }
                                    >
                                      <Download className="h-3 w-3" />
                                      Certificate PDF
                                    </Button>
                                  )}
                              </div>
                            </td>
                            {isStaff && (
                              <td className="no-print p-3.5 align-top">
                                <div className="flex flex-wrap gap-1.5">
                                  {!att.check_out_at && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={markingVolId === att.volunteer_id}
                                      className="bg-amber-800 text-white hover:bg-amber-900"
                                      onClick={() => handleStaffMark(att.event_id, att.volunteer_id, "checkout")}
                                    >
                                      Check Out
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isRowBusy}
                                    className="bg-emerald-700 text-white hover:bg-emerald-800"
                                    onClick={() => submitReview(att.id, "approved")}
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isRowBusy}
                                    onClick={() => openAdjustEditor(att)}
                                  >
                                    Adjust
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    disabled={isRowBusy}
                                    onClick={() => submitReview(att.id, "rejected")}
                                  >
                                    Reject
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                          {isStaff && isAdjusting && (
                            <tr className="no-print bg-slate-50/90 dark:bg-slate-900/80">
                              <td colSpan={6} className="p-3.5">
                                <div className="flex flex-wrap items-center gap-3">
                                  <Label htmlFor={`adjust-desktop-${att.id}`} className="text-xs font-semibold">
                                    Adjusted verified hours for {att.volunteer?.full_name || "volunteer"}:
                                  </Label>
                                  <div className="w-32">
                                    <Input
                                      id={`adjust-desktop-${att.id}`}
                                      type="number"
                                      step="0.25"
                                      min="0.1"
                                      max={MAX_MANUAL_DURATION_HOURS}
                                      value={adjustHoursInput}
                                      error={Boolean(adjustError)}
                                      onChange={(e) => {
                                        setAdjustHoursInput(e.target.value);
                                        setAdjustError("");
                                      }}
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    loading={isRowBusy}
                                    onClick={() => handleSaveAdjustedHours(att.id)}
                                  >
                                    Save Hours
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setAdjustingId(null);
                                      setAdjustError("");
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                  {adjustError && (
                                    <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                                      {adjustError}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </PageTransition>
  );
}
