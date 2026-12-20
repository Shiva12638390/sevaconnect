import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Calendar,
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
import { CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianDateTime,
  formatIndianTime,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import {
  attendanceManualSchema,
  sanitizeText,
  VALIDATION_LIMITS,
  zodToValidationResult
} from "../../lib/validation";
import { ApplicationItem, EventItem, User } from "../../types";

function toLocalDatetimeValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getIstDayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

function isEventActiveTodayIst(ev: EventItem): boolean {
  const todayIst = getIstDayKey(new Date());
  const startDate = new Date(ev.start_at);
  const endDate = new Date(ev.end_at);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return false;
  const startIst = getIstDayKey(startDate);
  const endIst = getIstDayKey(endDate);
  return startIst <= todayIst && endIst >= todayIst && ev.status !== "cancelled" && ev.status !== "draft";
}

function isEventEnded(ev: EventItem | undefined | null): boolean {
  if (!ev) return false;
  if (ev.status === "completed" || ev.status === "cancelled") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

function formatMethodBadgeKey(method: string): string {
  const norm = (method || "manual").toLowerCase();
  if (norm.includes("geo")) return "geofence";
  if (norm.includes("qr")) return "qr";
  if (norm.includes("auto_checkout")) return "auto_checkout";
  return "manual";
}

interface AttendanceItem {
  id: string;
  event_id: string;
  volunteer_id: string;
  check_in_at: string;
  check_out_at: string | null;
  duration_hours: number;
  method: string;
  checkout_method?: string | null;
  approval_status: string;
  notes: string;
  event?: { id: string; title: string; city: string; end_at?: string; status?: string };
  volunteer?: { id: string; full_name: string; email: string };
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
  { value: "incomplete", label: "Incomplete (Auto-Checkout)" },
  { value: "approved", label: "Approved" },
  { value: "adjusted", label: "Adjusted" },
  { value: "rejected", label: "Rejected" }
];

export function AttendancePage() {
  const { user, refreshUser } = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();
  const isStaff = user?.role === "admin" || user?.role === "coordinator";

  const [items, setItems] = useState<AttendanceItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [todayOnly, setTodayOnly] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");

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
  const [manualTouched, setManualTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Staff review & inline adjustment / incomplete approval state
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [adjustTargetStatus, setAdjustTargetStatus] = useState<"adjusted" | "approved">("adjusted");
  const [adjustHoursInput, setAdjustHoursInput] = useState("");
  const [adjustNoteInput, setAdjustNoteInput] = useState("");

  const eventScopeSeqRef = useRef(0);
  const eventAbortRef = useRef<AbortController | null>(null);

  const loadEventsList = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const params = new URLSearchParams();
      if (isStaff && user?.role !== "admin") {
        params.set("assigned_only", "true");
      }
      if (isStaff && todayOnly) {
        params.set("today_only", "true");
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const evRes = await apiFetch<{ items: EventItem[] }>(`/events${qs}`);
      let nextEvents = evRes.items;
      if (isStaff && todayOnly) {
        // Fallback IST day filter in case backend returns broader window
        const filtered = nextEvents.filter(isEventActiveTodayIst);
        if (filtered.length > 0 || nextEvents.every((e) => !isEventActiveTodayIst(e))) {
          nextEvents = filtered;
        }
      }
      setEvents(nextEvents);
      if (isStaff) {
        setStaffEventId((prev) =>
          prev && nextEvents.some((e) => e.id === prev) ? prev : nextEvents[0]?.id || ""
        );
      } else {
        setEvId((prev) =>
          prev && nextEvents.some((e) => e.id === prev) ? prev : nextEvents[0]?.id || ""
        );
      }
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Unable to load events.",
        tone: "error"
      });
    } finally {
      setLoadingEvents(false);
    }
  }, [isStaff, todayOnly, toast, user?.role]);

  const loadScopedAttendanceAndRoster = useCallback(
    async (targetEventId: string) => {
      if (eventAbortRef.current) {
        eventAbortRef.current.abort();
      }
      const controller = new AbortController();
      eventAbortRef.current = controller;
      const seq = ++eventScopeSeqRef.current;

      if (!isStaff) {
        setLoadingRecords(true);
        try {
          const attRes = await apiFetch<{ items: AttendanceItem[] }>("/attendance/me", {
            signal: controller.signal
          });
          if (seq !== eventScopeSeqRef.current) return;
          setItems(attRes.items);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
          if (seq !== eventScopeSeqRef.current) return;
          toast({
            message: error instanceof ApiError ? error.message : "Unable to load attendance.",
            tone: "error"
          });
        } finally {
          if (seq === eventScopeSeqRef.current) {
            setLoadingRecords(false);
          }
        }
        return;
      }

      if (!targetEventId) {
        setItems([]);
        setStaffRoster([]);
        setStaffVolId("");
        setLoadingRecords(false);
        setLoadingRoster(false);
        return;
      }

      // Immediately clear previous event data so stale records never leak across event switches
      setItems([]);
      setStaffRoster([]);
      setStaffVolId("");
      setAdjustingId(null);
      setLoadingRecords(true);
      setLoadingRoster(true);

      try {
        const params = new URLSearchParams();
        params.set("event_id", targetEventId);
        if (statusFilter !== "all") {
          params.set("approval_status", statusFilter);
        }

        const attPromise = apiFetch<{ items: AttendanceItem[] }>(`/attendance?${params.toString()}`, {
          signal: controller.signal
        });
        const appPromise = apiFetch<{ items: ApplicationItem[] }>(
          `/events/${targetEventId}/applications`,
          { signal: controller.signal }
        );
        const volPromise =
          user?.role === "admin"
            ? apiFetch<{ items: User[] }>("/volunteers?role=volunteer&status=approved", {
                signal: controller.signal
              })
            : Promise.resolve<{ items: User[] }>({ items: [] });

        const [attRes, appRes, volRes] = await Promise.all([attPromise, appPromise, volPromise]);
        if (seq !== eventScopeSeqRef.current) return;

        // Strictly scope attendance items by selected event_id
        setItems(attRes.items.filter((a) => a.event_id === targetEventId));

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
        setStaffVolId(nextList[0]?.id || "");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (seq !== eventScopeSeqRef.current) return;
        toast({
          message: error instanceof ApiError ? error.message : "Unable to load event attendance.",
          tone: "error"
        });
      } finally {
        if (seq === eventScopeSeqRef.current) {
          setLoadingRecords(false);
          setLoadingRoster(false);
        }
      }
    },
    [isStaff, statusFilter, toast, user?.role]
  );

  useEffect(() => {
    loadEventsList();
  }, [loadEventsList]);

  useEffect(() => {
    loadScopedAttendanceAndRoster(staffEventId);
    return () => {
      eventAbortRef.current?.abort();
    };
  }, [staffEventId, statusFilter, loadScopedAttendanceAndRoster]);

  const selectedStaffEvent = useMemo(
    () => events.find((e) => e.id === staffEventId) || null,
    [events, staffEventId]
  );
  const selectedStaffEventEnded = isEventEnded(selectedStaffEvent);

  const eventById = useMemo(() => {
    const map = new Map<string, EventItem>();
    for (const ev of events) {
      map.set(ev.id, ev);
    }
    return map;
  }, [events]);

  const eventOptions = useMemo(
    () =>
      events.map((ev) => ({
        value: ev.id,
        label: ev.city ? `${ev.title} (${ev.city})` : ev.title
      })),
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

  const activeManualEventId = isStaff ? staffEventId : evId;
  const manualValidation = useMemo(
    () =>
      zodToValidationResult(attendanceManualSchema, {
        eventId: activeManualEventId,
        volunteerId: staffVolId,
        isStaff,
        checkIn,
        checkOut,
        notes
      }),
    [activeManualEventId, staffVolId, isStaff, checkIn, checkOut, notes]
  );

  const adjustValidationError = useMemo(() => {
    const parsed = Number(adjustHoursInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_MANUAL_DURATION_HOURS) {
      return `Enter verified hours between 0.1 and ${MAX_MANUAL_DURATION_HOURS}.`;
    }
    const cleanNote = sanitizeText(adjustNoteInput);
    if (cleanNote.length < 3) {
      return "Audit note must be at least 3 characters.";
    }
    if (cleanNote.length > MAX_NOTES_LENGTH) {
      return `Audit note cannot exceed ${MAX_NOTES_LENGTH} characters.`;
    }
    return "";
  }, [adjustHoursInput, adjustNoteInput]);

  const handleStaffMark = async (
    eventId: string,
    volunteerId: string,
    action: "checkin" | "checkout" | "present"
  ) => {
    const targetEv = eventById.get(eventId);
    if (isEventEnded(targetEv)) {
      toast({ message: "Event Ended: live roll-call actions are closed.", tone: "warning" });
      return;
    }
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
      toast({ message: res.message, tone: "success" });
      await loadScopedAttendanceAndRoster(staffEventId);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to update attendance.",
        tone: "error"
      });
    } finally {
      setMarkingVolId(null);
    }
  };

  const summaryStats = useMemo(() => {
    let approvedCount = 0;
    let pendingOrIncompleteCount = 0;
    let totalHours = 0;
    for (const item of items) {
      if (item.approval_status === "approved" || item.approval_status === "adjusted") {
        approvedCount += 1;
      }
      if (item.approval_status === "pending" || item.approval_status === "incomplete") {
        pendingOrIncompleteCount += 1;
      }
      totalHours += Number(item.duration_hours || 0);
    }
    return {
      approvedCount,
      pendingCount: pendingOrIncompleteCount,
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
    adjusted_hours?: number,
    auditNotes?: string
  ) => {
    setReviewingId(attId);
    try {
      await apiFetch(`/attendance/${attId}/approve`, {
        method: "PATCH",
        body: JSON.stringify({
          approval_status,
          adjusted_hours,
          ...(auditNotes ? { notes: sanitizeText(auditNotes) } : {})
        })
      });
      toast({ message: `Attendance marked as ${approval_status}.`, tone: "success" });
      setAdjustingId(null);
      setAdjustHoursInput("");
      setAdjustNoteInput("");
      await loadScopedAttendanceAndRoster(staffEventId);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to update attendance.",
        tone: "error"
      });
    } finally {
      setReviewingId(null);
    }
  };

  const openAdjustEditor = (att: AttendanceItem, targetStatus: "adjusted" | "approved" = "adjusted") => {
    setAdjustingId(att.id);
    setAdjustTargetStatus(targetStatus);
    setAdjustHoursInput(String(att.duration_hours || 1));
    setAdjustNoteInput("");
  };

  const handleApproveClick = (att: AttendanceItem) => {
    if (att.approval_status === "incomplete") {
      // Incomplete auto-checkout records require an audit note before approving
      openAdjustEditor(att, "approved");
      return;
    }
    submitReview(att.id, "approved");
  };

  const handleSaveAdjustedHours = async (attId: string) => {
    if (adjustValidationError) {
      toast({ message: adjustValidationError, tone: "error" });
      return;
    }
    const parsed = Number(adjustHoursInput);
    await submitReview(
      attId,
      adjustTargetStatus,
      Number(parsed.toFixed(2)),
      sanitizeText(adjustNoteInput)
    );
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualTouched(true);
    if (!manualValidation.valid) {
      toast({ message: manualValidation.firstError || "Fix validation errors.", tone: "error" });
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/attendance/manual", {
        method: "POST",
        body: JSON.stringify({
          event_id: activeManualEventId,
          volunteer_id: isStaff ? staffVolId : undefined,
          check_in_at: new Date(checkIn).toISOString(),
          check_out_at: new Date(checkOut).toISOString(),
          notes: sanitizeText(notes),
          auto_approve: isStaff
        })
      });
      toast({
        message: isStaff
          ? "Attendance logged and approved for volunteer."
          : "Manual attendance request submitted for approval.",
        tone: "success"
      });
      setCheckIn("");
      setCheckOut("");
      setNotes("");
      setManualTouched(false);
      if (!isStaff) {
        await refreshUser();
      }
      await loadScopedAttendanceAndRoster(staffEventId);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Submission failed.",
        tone: "error"
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (path: string, filename: string) => {
    try {
      await downloadAuthenticatedFile(path, filename);
      toast({ message: `Downloaded ${filename}`, tone: "success" });
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to download PDF.",
        tone: "error"
      });
    }
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={isStaff ? "Attendance Operations" : "Service Ledger"}
          title={isStaff ? t("pages.attendanceStaffTitle") : t("pages.attendanceVolunteerTitle")}
          subtitle={
            isStaff
              ? "Scoped strictly to the selected event in IST. Review QR, Geofence, and auto-checkout records."
              : "Track verified field hours, log coordinator-confirmed manual sessions, and download service certificates."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isStaff && (
                <Link
                  to="/scanner"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  QR Scanner
                </Link>
              )}
              {!isStaff && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleDownloadPdf("/reports/volunteers/me/hours.pdf", "my-service-hours.pdf")}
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
        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          {isStaff ? (
            <>
              <StatCard
                label="Loaded Records"
                value={items.length}
                hint="Strictly scoped to selected event"
                icon={<Clock className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
                tone="slate"
                className="glass-card h-full"
              />
              <StatCard
                label="Pending / Incomplete"
                value={summaryStats.pendingCount}
                hint="Awaiting coordinator review"
                icon={<Hourglass className="h-4 w-4 text-ember-600 dark:text-ember-400" />}
                tone="ember"
                delay={0.05}
                className="glass-card h-full"
              />
              <StatCard
                label="Logged Hours"
                value={summaryStats.totalHours}
                decimals={1}
                suffix=" hrs"
                hint="Capped to event window"
                icon={<CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
                tone="teal"
                delay={0.1}
                className="glass-card h-full"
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
                className="glass-card h-full"
              />
              <StatCard
                label="Approved Sessions"
                value={summaryStats.approvedCount}
                hint="Eligible for certificates"
                icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                tone="emerald"
                delay={0.05}
                className="glass-card h-full"
              />
              <StatCard
                label="Pending Review"
                value={summaryStats.pendingCount}
                hint="Awaiting coordinator sign-off"
                icon={<Hourglass className="h-4 w-4 text-ember-600 dark:text-ember-400" />}
                tone="ember"
                delay={0.1}
                className="glass-card h-full"
              />
            </>
          )}
        </div>

        {/* Staff Roll-Call & Take Attendance Workspace */}
        {isStaff && (
          <section className="glass-card no-print min-w-0">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-6 pb-4">
              <div className="min-w-0 flex-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Take Attendance (IST Active Events &amp; Roll Call)
                </CardTitle>
                <CardDescription>
                  Defaults to today&apos;s active events in IST. All check-in/out actions and roster are strictly scoped to the selected event.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 bg-white/70 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => setTodayOnly(true)}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                      todayOnly
                        ? "bg-teal-700 text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    Today (IST)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTodayOnly(false)}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                      !todayOnly
                        ? "bg-teal-700 text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    All Events
                  </button>
                </div>
                {staffRoster.length > 0 && !selectedStaffEventEnded && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowStaffManualForm((v) => !v)}
                  >
                    {showStaffManualForm ? "Hide Custom Time Form" : "Custom Time Entry"}
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-6 pt-0">
              {loadingEvents ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : events.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <span>
                    {todayOnly
                      ? "No active events scheduled for today in IST."
                      : user?.role === "coordinator"
                        ? "No events are assigned to your Coordinator account yet."
                        : "No events found yet. Create an event under Manage Events first."}
                  </span>
                  {todayOnly && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setTodayOnly(false)}>
                      <Calendar className="h-3.5 w-3.5" /> Show All Events
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2 md:items-end">
                    <div className="space-y-1.5">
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
                              {ev.city ? `${ev.title} (${ev.city})` : ev.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {selectedStaffEvent && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/60 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {formatIndianTimeRange(selectedStaffEvent.start_at, selectedStaffEvent.end_at)} IST
                          </div>
                          <div className="truncate text-[11px] text-teal-700 dark:text-teal-400">
                            {formatRelativeIst(selectedStaffEvent.start_at)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge value={selectedStaffEvent.status} />
                          {selectedStaffEventEnded && <StatusBadge value="ended" label="Event Ended" />}
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedStaffEventEnded && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                    >
                      <span>
                        <strong>Event Ended:</strong> Live Check In, Check Out, and Mark Present actions are closed. You can still review or adjust existing attendance records below with an audit note.
                      </span>
                      <StatusBadge value="ended" label="Event Ended" />
                    </div>
                  )}

                  {loadingRoster ? (
                    <Skeleton className="h-20 w-full rounded-xl" />
                  ) : staffRoster.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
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
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  title={vol.full_name}
                                  className="truncate font-semibold text-slate-900 dark:text-slate-100"
                                >
                                  {vol.full_name}
                                </span>
                                {vol.enrolled && <StatusBadge value="approved" label="Enrolled" />}
                                {openAtt && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                                    Checked in {formatIndianTime(openAtt.check_in_at)} IST
                                  </span>
                                )}
                              </div>
                              {vol.email && (
                                <p title={vol.email} className="truncate text-slate-500 dark:text-slate-400">
                                  {vol.email}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {selectedStaffEventEnded ? (
                                <StatusBadge value="ended" label="Event Ended" />
                              ) : openAtt ? (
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

                  {showStaffManualForm && !selectedStaffEventEnded && staffRoster.length > 0 && (
                    <form
                      onSubmit={handleManualSubmit}
                      noValidate
                      className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800"
                    >
                      <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-manual-volunteer" requiredMark>
                            Volunteer
                          </Label>
                          <Select
                            value={staffVolId}
                            items={staffVolunteerOptions}
                            onValueChange={(value) => {
                              if (value !== null) setStaffVolId(value);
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
                          {manualTouched && manualValidation.errors.volunteerId && (
                            <p className="text-xs font-medium text-destructive">
                              {manualValidation.errors.volunteerId}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-check-in" requiredMark>
                            Check-in Date &amp; Time (IST)
                          </Label>
                          <Input
                            id="staff-check-in"
                            type="datetime-local"
                            max={toLocalDatetimeValue(new Date())}
                            value={checkIn}
                            error={Boolean(manualTouched && manualValidation.errors.checkIn)}
                            className="font-mono text-xs"
                            onChange={(e) => setCheckIn(e.target.value)}
                            onBlur={() => setManualTouched(true)}
                          />
                          {manualTouched && manualValidation.errors.checkIn && (
                            <p className="text-xs font-medium text-destructive">
                              {manualValidation.errors.checkIn}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="staff-check-out" requiredMark>
                            Check-out Date &amp; Time (IST)
                          </Label>
                          <Input
                            id="staff-check-out"
                            type="datetime-local"
                            max={toLocalDatetimeValue(new Date())}
                            value={checkOut}
                            error={Boolean(manualTouched && manualValidation.errors.checkOut)}
                            className="font-mono text-xs"
                            onChange={(e) => setCheckOut(e.target.value)}
                            onBlur={() => setManualTouched(true)}
                          />
                          {manualTouched && manualValidation.errors.checkOut && (
                            <p className="text-xs font-medium text-destructive">
                              {manualValidation.errors.checkOut}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <FieldLabelWithCounter
                          htmlFor="staff-notes"
                          label="Field Notes (optional)"
                          current={sanitizeText(notes).length}
                          max={MAX_NOTES_LENGTH}
                        />
                        <Textarea
                          id="staff-notes"
                          rows={2}
                          maxLength={MAX_NOTES_LENGTH}
                          value={notes}
                          error={Boolean(manualTouched && manualValidation.errors.notes)}
                          onChange={(e) => setNotes(e.target.value)}
                          onBlur={() => setManualTouched(true)}
                          placeholder="Verified attendance note..."
                        />
                        {manualTouched && manualValidation.errors.notes && (
                          <p className="text-xs font-medium text-destructive">
                            {manualValidation.errors.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {estimatedDuration !== null
                            ? `Estimated duration: ${estimatedDuration} hrs (capped to event window)`
                            : "Staff manual entries are marked Approved immediately."}
                        </span>
                        <Button
                          type="submit"
                          loading={submitting}
                          disabled={!manualValidation.valid || submitting}
                        >
                          Log &amp; Approve Hours
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </CardContent>
          </section>
        )}

        {/* Volunteer Manual Hours Form */}
        {!isStaff && (
          <section className="glass-card no-print">
            <CardHeader className="p-6 pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Submit Manual Hours Request
              </CardTitle>
              <CardDescription>
                Missed a QR scan? Submit your check-in and check-out times for coordinator verification (up to 48 hours per log).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0">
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
                        if (value !== null) setEvId(value);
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
                    {manualTouched && manualValidation.errors.eventId && (
                      <p className="text-xs font-medium text-destructive">
                        {manualValidation.errors.eventId}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="attendance-check-in" requiredMark>
                      Check-in Date &amp; Time (IST)
                    </Label>
                    <Input
                      id="attendance-check-in"
                      type="datetime-local"
                      max={toLocalDatetimeValue(new Date())}
                      value={checkIn}
                      error={Boolean(manualTouched && manualValidation.errors.checkIn)}
                      className="font-mono text-xs"
                      onChange={(e) => setCheckIn(e.target.value)}
                      onBlur={() => setManualTouched(true)}
                    />
                    {manualTouched && manualValidation.errors.checkIn && (
                      <p className="text-xs font-medium text-destructive">
                        {manualValidation.errors.checkIn}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="attendance-check-out" requiredMark>
                      Check-out Date &amp; Time (IST)
                    </Label>
                    <Input
                      id="attendance-check-out"
                      type="datetime-local"
                      max={toLocalDatetimeValue(new Date())}
                      value={checkOut}
                      error={Boolean(manualTouched && manualValidation.errors.checkOut)}
                      className="font-mono text-xs"
                      onChange={(e) => setCheckOut(e.target.value)}
                      onBlur={() => setManualTouched(true)}
                    />
                    {manualTouched && manualValidation.errors.checkOut && (
                      <p className="text-xs font-medium text-destructive">
                        {manualValidation.errors.checkOut}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <FieldLabelWithCounter
                    htmlFor="attendance-notes"
                    label="Field Notes (optional)"
                    current={sanitizeText(notes).length}
                    max={MAX_NOTES_LENGTH}
                  />
                  <Textarea
                    id="attendance-notes"
                    rows={2}
                    maxLength={MAX_NOTES_LENGTH}
                    value={notes}
                    error={Boolean(manualTouched && manualValidation.errors.notes)}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={() => setManualTouched(true)}
                    placeholder="Notes (e.g. Coordinator confirmed registration desk duty)"
                  />
                  {manualTouched && manualValidation.errors.notes && (
                    <p className="text-xs font-medium text-destructive">
                      {manualValidation.errors.notes}
                    </p>
                  )}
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
                  <Button
                    type="submit"
                    loading={submitting}
                    disabled={events.length === 0 || !manualValidation.valid || submitting}
                  >
                    Submit Hours Request
                  </Button>
                </div>
              </form>
            </CardContent>
          </section>
        )}

        {/* Filter bar for staff */}
        {isStaff && (
          <section className="glass-card no-print">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Filter className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>
                  {selectedStaffEvent
                    ? `Submissions for ${selectedStaffEvent.title}`
                    : "Filter submissions by review status"}
                </span>
              </div>
              <div className="w-full sm:w-64">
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
          </section>
        )}

        {/* Loading, Empty, or Responsive Ledger */}
        {loadingRecords ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title={isStaff ? "No attendance submissions for this event" : "No service hours recorded yet"}
            description={
              isStaff
                ? "Try switching the status filter or selecting another event above."
                : "Your QR check-ins, geofence logs, and manual hour requests will appear here once recorded."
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
                const rowEvent = eventById.get(att.event_id);
                const rowEventEnded = isEventEnded(rowEvent) || att.event?.status === "completed" || att.event?.status === "cancelled";

                return (
                  <StaggerItem key={att.id}>
                    <div className="glass-card space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isStaff && (
                            <p
                              title={att.volunteer?.full_name || att.volunteer_id}
                              className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100"
                            >
                              {att.volunteer?.full_name || att.volunteer_id}
                            </p>
                          )}
                          <p
                            title={att.event?.title || att.event_id}
                            className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200"
                          >
                            {att.event?.title || att.event_id}
                          </p>
                          {isStaff && att.volunteer?.email && (
                            <p title={att.volunteer.email} className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {att.volunteer.email}
                            </p>
                          )}
                        </div>
                        <StatusBadge value={att.approval_status} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/80 px-3 py-2 text-xs dark:bg-slate-900/70">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={formatMethodBadgeKey(att.method)} />
                          {att.checkout_method === "auto_checkout" && <StatusBadge value="auto_checkout" />}
                        </div>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {att.duration_hours} hrs
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {formatIndianDateTime(att.check_in_at)} IST
                        {att.check_out_at ? ` → ${formatIndianTime(att.check_out_at)} IST` : " (Active)"}
                      </p>

                      {att.notes && (
                        <p title={att.notes} className="line-clamp-2 text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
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
                            handleDownloadPdf(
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
                            {!att.check_out_at && !rowEventEnded && (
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
                              onClick={() => handleApproveClick(att)}
                            >
                              {att.approval_status === "incomplete" ? "Review & Approve" : "Approve"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isRowBusy}
                              className="flex-1"
                              onClick={() => openAdjustEditor(att, "adjusted")}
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
                            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                              <Label htmlFor={`adjust-mobile-${att.id}`} className="text-xs font-semibold">
                                {adjustTargetStatus === "approved"
                                  ? "Approve Incomplete Record (Audit Note Required)"
                                  : "Adjust Verified Hours (Audit Note Required)"}
                              </Label>
                              <Input
                                id={`adjust-mobile-${att.id}`}
                                type="number"
                                step="0.25"
                                min="0.1"
                                max={MAX_MANUAL_DURATION_HOURS}
                                value={adjustHoursInput}
                                onChange={(e) => setAdjustHoursInput(e.target.value)}
                              />
                              <div>
                                <FieldLabelWithCounter
                                  htmlFor={`adjust-note-mobile-${att.id}`}
                                  label="Audit Note (min 3 chars)"
                                  requiredMark
                                  current={sanitizeText(adjustNoteInput).length}
                                  max={MAX_NOTES_LENGTH}
                                />
                                <Textarea
                                  id={`adjust-note-mobile-${att.id}`}
                                  rows={2}
                                  maxLength={MAX_NOTES_LENGTH}
                                  value={adjustNoteInput}
                                  error={Boolean(adjustValidationError)}
                                  onChange={(e) => setAdjustNoteInput(e.target.value)}
                                  placeholder="Reason for adjustment or approving incomplete session..."
                                />
                              </div>
                              {adjustValidationError && (
                                <p className="text-xs font-medium text-destructive">{adjustValidationError}</p>
                              )}
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={isRowBusy}
                                  disabled={Boolean(adjustValidationError) || isRowBusy}
                                  onClick={() => handleSaveAdjustedHours(att.id)}
                                >
                                  Save &amp; {adjustTargetStatus === "approved" ? "Approve" : "Adjust"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setAdjustingId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerList>

            {/* Desktop Tabular Ledger (>=768px) */}
            <section className="glass-card hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
                    <tr>
                      {isStaff && <th className="p-4 font-semibold">Volunteer</th>}
                      <th className="p-4 font-semibold">Event &amp; Notes</th>
                      <th className="p-4 font-semibold">Method &amp; Time (IST)</th>
                      <th className="p-4 font-semibold">Hours</th>
                      <th className="p-4 font-semibold">Approval</th>
                      {isStaff && <th className="no-print p-4 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((att) => {
                      const isAdjusting = adjustingId === att.id;
                      const isRowBusy = reviewingId === att.id;
                      const rowEvent = eventById.get(att.event_id);
                      const rowEventEnded = isEventEnded(rowEvent) || att.event?.status === "completed" || att.event?.status === "cancelled";

                      return (
                        <React.Fragment key={att.id}>
                          <tr className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                            {isStaff && (
                              <td className="max-w-[200px] p-4 align-top">
                                <div
                                  title={att.volunteer?.full_name || att.volunteer_id}
                                  className="truncate font-semibold text-slate-900 dark:text-slate-100"
                                >
                                  {att.volunteer?.full_name || att.volunteer_id}
                                </div>
                                <div
                                  title={att.volunteer?.email}
                                  className="truncate text-slate-500 dark:text-slate-400"
                                >
                                  {att.volunteer?.email}
                                </div>
                              </td>
                            )}
                            <td className="max-w-[260px] p-4 align-top">
                              <div
                                title={att.event?.title || att.event_id}
                                className="truncate font-medium text-slate-900 dark:text-slate-100"
                              >
                                {att.event?.title || att.event_id}
                              </div>
                              {att.notes && (
                                <div
                                  title={att.notes}
                                  className="mt-0.5 truncate text-slate-500 dark:text-slate-400"
                                >
                                  {att.notes}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap p-4 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusBadge value={formatMethodBadgeKey(att.method)} />
                                {att.checkout_method === "auto_checkout" && (
                                  <StatusBadge value="auto_checkout" />
                                )}
                              </div>
                              <div className="mt-1 text-slate-600 dark:text-slate-300">
                                {formatIndianDateTime(att.check_in_at)} IST
                                {att.check_out_at ? ` → ${formatIndianTime(att.check_out_at)} IST` : " (Active)"}
                              </div>
                            </td>
                            <td className="whitespace-nowrap p-4 align-top font-bold tabular-nums text-slate-900 dark:text-slate-100">
                              {att.duration_hours} hrs
                            </td>
                            <td className="p-4 align-top">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge value={att.approval_status} />
                                {!isStaff &&
                                  (att.approval_status === "approved" || att.approval_status === "adjusted") && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        handleDownloadPdf(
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
                              <td className="no-print p-4 align-top">
                                <div className="flex flex-wrap gap-1.5">
                                  {!att.check_out_at && !rowEventEnded && (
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
                                  {!att.check_out_at && rowEventEnded && (
                                    <StatusBadge value="ended" label="Event Ended" />
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isRowBusy}
                                    className="bg-emerald-700 text-white hover:bg-emerald-800"
                                    onClick={() => handleApproveClick(att)}
                                  >
                                    {att.approval_status === "incomplete" ? "Review & Approve" : "Approve"}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isRowBusy}
                                    onClick={() => openAdjustEditor(att, "adjusted")}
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
                              <td colSpan={6} className="p-4">
                                <div className="grid gap-3 md:grid-cols-12 md:items-end">
                                  <div className="md:col-span-3">
                                    <Label htmlFor={`adjust-desktop-${att.id}`} className="text-xs font-semibold">
                                      {adjustTargetStatus === "approved"
                                        ? `Verified hours (${att.volunteer?.full_name || "volunteer"})`
                                        : `Adjusted hours (${att.volunteer?.full_name || "volunteer"})`}
                                    </Label>
                                    <Input
                                      id={`adjust-desktop-${att.id}`}
                                      type="number"
                                      step="0.25"
                                      min="0.1"
                                      max={MAX_MANUAL_DURATION_HOURS}
                                      value={adjustHoursInput}
                                      onChange={(e) => setAdjustHoursInput(e.target.value)}
                                    />
                                  </div>
                                  <div className="md:col-span-6">
                                    <FieldLabelWithCounter
                                      htmlFor={`adjust-note-desktop-${att.id}`}
                                      label="Required Audit Note (min 3 chars)"
                                      requiredMark
                                      current={sanitizeText(adjustNoteInput).length}
                                      max={MAX_NOTES_LENGTH}
                                    />
                                    <Input
                                      id={`adjust-note-desktop-${att.id}`}
                                      maxLength={MAX_NOTES_LENGTH}
                                      value={adjustNoteInput}
                                      error={Boolean(adjustValidationError)}
                                      onChange={(e) => setAdjustNoteInput(e.target.value)}
                                      placeholder="Explain hours adjustment or incomplete auto-checkout verification..."
                                    />
                                  </div>
                                  <div className="flex gap-2 md:col-span-3">
                                    <Button
                                      type="button"
                                      size="sm"
                                      loading={isRowBusy}
                                      disabled={Boolean(adjustValidationError) || isRowBusy}
                                      onClick={() => handleSaveAdjustedHours(att.id)}
                                    >
                                      Save &amp; {adjustTargetStatus === "approved" ? "Approve" : "Adjust"}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setAdjustingId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                                {adjustValidationError && (
                                  <p className="mt-2 text-xs font-medium text-destructive">
                                    {adjustValidationError}
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </PageTransition>
  );
}
