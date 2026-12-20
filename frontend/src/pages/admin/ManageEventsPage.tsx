import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Edit3,
  ImagePlus,
  Plus,
  QrCode,
  Rocket,
  Search,
  Sparkles,
  Users,
  X
} from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch, ApiError } from "../../api/client";
import { BlinkitLocationPicker } from "../../components/map/LocationPickerMap";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { ChipInput } from "../../components/ui/ChipInput";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import { API_BASE } from "../../lib/apiConfig";
import { CAUSE_OPTIONS } from "../../lib/causes";
import {
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import { formatStructuredAddressLine, type StructuredAddress } from "../../lib/locationSearch";
import {
  eventCreateSchema,
  eventUpdateSchema,
  parseAndValidateTagList,
  sanitizeText,
  shiftSchema,
  SUGGESTED_SKILLS,
  VALIDATION_LIMITS,
  validateUploadFile,
  zodToValidationResult
} from "../../lib/validation";
import { ApplicationItem, EventItem, ShiftItem, SuggestedVolunteer, User } from "../../types";

type EventTab = "upcoming" | "ongoing" | "completed" | "cancelled" | "drafts";
type SortOption = "start_at" | "registrations" | "hours" | "volunteers_needed";

const EVENT_TABS: Array<{ id: EventTab; label: string }> = [
  { id: "upcoming", label: "Upcoming" },
  { id: "ongoing", label: "Ongoing" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "drafts", label: "Drafts" }
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "start_at", label: "Sort: Start Date" },
  { value: "registrations", label: "Sort: Registrations" },
  { value: "hours", label: "Sort: Verified Hours" },
  { value: "volunteers_needed", label: "Sort: Capacity" }
];

const SKILL_SUGGESTIONS = SUGGESTED_SKILLS.map((s) => ({
  value: s,
  label: s.replace(/_/g, " ")
}));

const COVER_UPLOAD_OPTIONS = {
  maxBytes: 5 * 1024 * 1024,
  allowedTypes: ["image/png", "image/jpeg", "image/webp"] as const,
  allowedExtensions: [".png", ".jpg", ".jpeg", ".webp"] as const,
  label: "Cover image"
};

const PAGE_SIZE = 10;

function toLocalDatetimeValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isEventEnded(ev: EventItem | undefined | null): boolean {
  if (!ev) return false;
  if (ev.status === "completed" || ev.status === "cancelled") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

function resolveCoverUrl(ev: EventItem): string | null {
  if (!ev.has_cover_image && !ev.cover_image_url) return null;
  if (ev.cover_image_url) {
    if (/^https?:\/\//i.test(ev.cover_image_url)) return ev.cover_image_url;
    if (ev.cover_image_url.startsWith("/api/")) {
      return `${API_BASE}${ev.cover_image_url.replace(/^\/api/, "")}`;
    }
    return ev.cover_image_url;
  }
  return `${API_BASE}/events/${ev.id}/cover`;
}

interface EventFormState {
  title: string;
  description: string;
  cause: string;
  address: string;
  house_building: string;
  street: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  startAt: string;
  endAt: string;
  volunteersNeeded: number;
  requiredSkills: string[];
  coordinatorIds: string[];
}

function makeDefaultCreateForm(): EventFormState {
  return {
    title: "",
    description: "",
    cause: "Education",
    address: "",
    house_building: "",
    street: "",
    area: "",
    landmark: "",
    city: "New Delhi",
    state: "Delhi",
    pincode: "110001",
    lat: 28.6139,
    lng: 77.209,
    startAt: toLocalDatetimeValue(new Date(Date.now() + 86400000 * 3)),
    endAt: toLocalDatetimeValue(new Date(Date.now() + 86400000 * 3 + 14400000)),
    volunteersNeeded: 10,
    requiredSkills: ["teaching", "counseling"],
    coordinatorIds: []
  };
}

function makeEditForm(ev: EventItem): EventFormState {
  return {
    title: ev.title,
    description: ev.description,
    cause: ev.cause,
    address: ev.address,
    house_building: ev.house_building || "",
    street: ev.street || "",
    area: ev.area || "",
    landmark: ev.landmark || "",
    city: ev.city || "",
    state: ev.state || "",
    pincode: ev.pincode || "",
    lat: ev.lat ?? 28.6139,
    lng: ev.lng ?? 77.209,
    startAt: toLocalDatetimeValue(new Date(ev.start_at)),
    endAt: toLocalDatetimeValue(new Date(ev.end_at)),
    volunteersNeeded: ev.volunteers_needed,
    requiredSkills: ev.required_skills || [],
    coordinatorIds: ev.coordinator_ids || []
  };
}

export function ManageEventsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";

  // List & filter state
  const [activeTab, setActiveTab] = useState<EventTab>("upcoming");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("start_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [totalEvents, setTotalEvents] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string>("");

  // Selected event workspace state
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedVolunteer[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [coordinators, setCoordinators] = useState<User[]>([]);
  const [editCoordIds, setEditCoordIds] = useState<string[]>([]);
  const [savingCoords, setSavingCoords] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  // Create / Edit Modal state
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formState, setFormState] = useState<EventFormState>(makeDefaultCreateForm);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string>("");
  const [submittingEvent, setSubmittingEvent] = useState(false);

  // Create Shift Form
  const [shiftTitle, setShiftTitle] = useState("");
  const [shiftCap, setShiftCap] = useState(5);
  const [shiftStart, setShiftStart] = useState("");
  const [shiftEnd, setShiftEnd] = useState("");
  const [shiftTouched, setShiftTouched] = useState(false);
  const [creatingShift, setCreatingShift] = useState(false);

  const listSeqRef = useRef(0);
  const detailsSeqRef = useRef(0);

  const loadEvents = useCallback(async () => {
    const seq = ++listSeqRef.current;
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      params.set("bucket", activeTab);
      params.set("include_stats", "true");
      params.set("page", String(page));
      params.set("page_size", String(PAGE_SIZE));
      if (!isAdmin) params.set("assigned_only", "true");
      if (appliedSearch.trim()) params.set("q", appliedSearch.trim());
      if (dateFrom) params.set("date_from", `${dateFrom}T00:00:00+05:30`);
      if (dateTo) params.set("date_to", `${dateTo}T23:59:59+05:30`);

      // Backend supports start_at, created_at, volunteers_needed, approved_count
      const serverSort =
        sortBy === "registrations"
          ? "approved_count"
          : sortBy === "hours"
            ? "start_at"
            : sortBy;
      params.set("sort_by", serverSort);
      params.set("sort_dir", sortDir);

      const res = await apiFetch<{ items: EventItem[]; total: number }>(`/events?${params.toString()}`);
      if (seq !== listSeqRef.current) return;

      let nextItems = [...res.items];
      if (sortBy === "registrations") {
        nextItems.sort((a, b) => {
          const av = a.stats?.registrations_count ?? a.approved_count;
          const bv = b.stats?.registrations_count ?? b.approved_count;
          return sortDir === "asc" ? av - bv : bv - av;
        });
      } else if (sortBy === "hours") {
        nextItems.sort((a, b) => {
          const av = a.stats?.verified_hours ?? 0;
          const bv = b.stats?.verified_hours ?? 0;
          return sortDir === "asc" ? av - bv : bv - av;
        });
      }

      setEvents(nextItems);
      setTotalEvents(res.total ?? nextItems.length);
      setSelectedId((prev) => {
        if (prev && nextItems.some((e) => e.id === prev)) return prev;
        return nextItems[0]?.id || "";
      });
    } catch (error) {
      if (seq !== listSeqRef.current) return;
      toast({
        message: error instanceof ApiError ? error.message : "Failed to load events.",
        tone: "error"
      });
    } finally {
      if (seq === listSeqRef.current) {
        setLoadingList(false);
      }
    }
  }, [activeTab, appliedSearch, dateFrom, dateTo, isAdmin, page, sortBy, sortDir, toast]);

  const loadCoordinators = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await apiFetch<{ items: User[] }>("/volunteers?role=coordinator&status=approved");
      setCoordinators(res.items);
    } catch {
      // Ignore if unavailable
    }
  }, [isAdmin]);

  const loadEventDetails = useCallback(
    async (evId: string) => {
      if (!evId) {
        setApps([]);
        setShifts([]);
        setSuggestions([]);
        return;
      }
      const seq = ++detailsSeqRef.current;
      setLoadingWorkspace(true);
      try {
        const [appRes, shRes, sugRes] = await Promise.all([
          apiFetch<{ items: ApplicationItem[] }>(`/events/${evId}/applications`),
          apiFetch<{ items: ShiftItem[] }>(`/events/${evId}/shifts`),
          apiFetch<{ items: SuggestedVolunteer[] }>(`/events/${evId}/suggested-volunteers`)
        ]);
        if (seq !== detailsSeqRef.current) return;
        setApps(appRes.items);
        setShifts(shRes.items);
        setSuggestions(sugRes.items);
      } catch (error) {
        if (seq !== detailsSeqRef.current) return;
        toast({
          message: error instanceof ApiError ? error.message : "Could not load event workspace.",
          tone: "error"
        });
      } finally {
        if (seq === detailsSeqRef.current) {
          setLoadingWorkspace(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    loadCoordinators();
  }, [loadCoordinators]);

  useEffect(() => {
    loadEventDetails(selectedId);
  }, [selectedId, loadEventDetails]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedId) || null,
    [events, selectedId]
  );

  useEffect(() => {
    if (selectedEvent) {
      setEditCoordIds(selectedEvent.coordinator_ids || []);
      setShiftStart(toLocalDatetimeValue(new Date(selectedEvent.start_at)));
      setShiftEnd(toLocalDatetimeValue(new Date(selectedEvent.end_at)));
    } else {
      setEditCoordIds([]);
    }
  }, [selectedEvent]);

  useEffect(() => {
    return () => {
      if (coverPreview && coverPreview.startsWith("blob:")) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  // Zod live validation for Create / Edit Event Modal
  const eventValidation = useMemo(() => {
    const schema = modalMode === "edit" ? eventUpdateSchema : eventCreateSchema;
    return zodToValidationResult(schema, {
      title: formState.title,
      description: formState.description,
      cause: formState.cause,
      address: formState.address,
      city: formState.city,
      pincode: formState.pincode,
      house_building: formState.house_building,
      street: formState.street,
      area: formState.area,
      landmark: formState.landmark,
      state: formState.state,
      startAt: formState.startAt,
      endAt: formState.endAt,
      volunteersNeeded: Number(formState.volunteersNeeded),
      requiredSkills: formState.requiredSkills
    });
  }, [formState, modalMode]);

  const shiftValidation = useMemo(
    () =>
      zodToValidationResult(shiftSchema, {
        title: shiftTitle,
        startAt: shiftStart,
        endAt: shiftEnd,
        capacity: Number(shiftCap)
      }),
    [shiftTitle, shiftStart, shiftEnd, shiftCap]
  );

  const openCreateModal = () => {
    setEditingEvent(null);
    setFormState(makeDefaultCreateForm());
    setTouchedFields({});
    setSubmitAttempted(false);
    setCoverFile(null);
    setCoverPreview(null);
    setCoverError("");
    setModalMode("create");
  };

  const openEditModal = (ev: EventItem) => {
    if (isEventEnded(ev)) {
      toast({ message: "Event has ended and cannot be edited.", tone: "warning" });
      return;
    }
    setEditingEvent(ev);
    setFormState(makeEditForm(ev));
    setTouchedFields({});
    setSubmitAttempted(false);
    setCoverFile(null);
    setCoverPreview(resolveCoverUrl(ev));
    setCoverError("");
    setModalMode("edit");
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingEvent(null);
    setCoverFile(null);
    setCoverError("");
  };

  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const errMsg = validateUploadFile(file, COVER_UPLOAD_OPTIONS);
    if (errMsg) {
      setCoverError(errMsg);
      setCoverFile(null);
      toast({ message: errMsg, tone: "error" });
      return;
    }
    setCoverError("");
    setCoverFile(file);
    setCoverPreview((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const handleLocationAddressChange = useCallback((addr: StructuredAddress) => {
    setFormState((prev) => {
      const composed = formatStructuredAddressLine(addr);
      return {
        ...prev,
        house_building: addr.house_building,
        street: addr.street,
        area: addr.area,
        landmark: addr.landmark,
        city: addr.city || prev.city,
        state: addr.state,
        pincode: addr.pincode || prev.pincode,
        lat: addr.lat,
        lng: addr.lng,
        address: composed || prev.address
      };
    });
  }, []);

  const handleSubmitEvent = async (targetStatus: "open" | "draft") => {
    setSubmitAttempted(true);
    if (!eventValidation.valid || coverError) {
      toast({ message: coverError || eventValidation.firstError || "Fix form errors first.", tone: "error" });
      return;
    }

    setSubmittingEvent(true);
    try {
      const payload = {
        title: sanitizeText(formState.title),
        description: sanitizeText(formState.description),
        cause: sanitizeText(formState.cause),
        address: sanitizeText(formState.address),
        house_building: sanitizeText(formState.house_building),
        street: sanitizeText(formState.street),
        area: sanitizeText(formState.area),
        landmark: sanitizeText(formState.landmark),
        state: sanitizeText(formState.state),
        city: sanitizeText(formState.city),
        pincode: formState.pincode.trim(),
        lat: formState.lat,
        lng: formState.lng,
        volunteers_needed: Number(formState.volunteersNeeded),
        required_skills: formState.requiredSkills,
        start_at: new Date(formState.startAt).toISOString(),
        end_at: new Date(formState.endAt).toISOString(),
        ...(isAdmin ? { coordinator_ids: formState.coordinatorIds } : {})
      };

      let savedId: string;
      let successMsg: string;
      if (modalMode === "create") {
        const created = await apiFetch<EventItem & { nearby_alerts_sent?: number }>("/events", {
          method: "POST",
          body: JSON.stringify({ ...payload, status: targetStatus })
        });
        savedId = created.id;
        successMsg =
          targetStatus === "draft"
            ? "Event saved to Drafts."
            : `Event published! Sent nearby alerts to ${created.nearby_alerts_sent ?? 0} volunteer(s).`;
      } else if (editingEvent) {
        await apiFetch<EventItem>(`/events/${editingEvent.id}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        savedId = editingEvent.id;
        successMsg = "Event details updated.";
      } else {
        return;
      }

      if (coverFile) {
        const fd = new FormData();
        fd.append("file", coverFile);
        await apiFetch<EventItem>(`/events/${savedId}/cover`, {
          method: "POST",
          body: fd
        });
      }

      toast({ message: successMsg, tone: "success" });
      closeModal();
      if (modalMode === "create" && targetStatus === "draft") {
        setActiveTab("drafts");
        setPage(1);
      } else {
        await loadEvents();
      }
      setSelectedId(savedId);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to save event.",
        tone: "error"
      });
    } finally {
      setSubmittingEvent(false);
    }
  };

  const handleStatusChange = async (ev: EventItem, nextStatus: "open" | "completed" | "cancelled") => {
    setStatusBusyId(ev.id);
    try {
      await apiFetch(`/events/${ev.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      toast({
        message:
          nextStatus === "open"
            ? `Published "${ev.title}" and notified nearby volunteers.`
            : `Event "${ev.title}" marked as ${nextStatus}.`,
        tone: "success"
      });
      await loadEvents();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Could not update event status.",
        tone: "error"
      });
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleReviewApp = async (appId: string, status: "approved" | "rejected") => {
    if (isEventEnded(selectedEvent)) {
      toast({ message: "Event has ended; applications are locked.", tone: "warning" });
      return;
    }
    try {
      await apiFetch(`/applications/${appId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      toast({ message: `Application ${status}.`, tone: "success" });
      await Promise.all([loadEvents(), loadEventDetails(selectedId)]);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to review application.",
        tone: "error"
      });
    }
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setShiftTouched(true);
    if (!selectedId || !selectedEvent) return;
    if (isEventEnded(selectedEvent)) {
      toast({ message: "Event has ended; cannot create shifts.", tone: "warning" });
      return;
    }
    if (!shiftValidation.valid) {
      toast({ message: shiftValidation.firstError, tone: "error" });
      return;
    }

    setCreatingShift(true);
    try {
      await apiFetch(`/events/${selectedId}/shifts`, {
        method: "POST",
        body: JSON.stringify({
          title: sanitizeText(shiftTitle),
          capacity: Number(shiftCap),
          start_at: new Date(shiftStart).toISOString(),
          end_at: new Date(shiftEnd).toISOString()
        })
      });
      setShiftTitle("");
      setShiftTouched(false);
      toast({ message: "Shift added to event.", tone: "success" });
      await loadEventDetails(selectedId);
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to create shift.",
        tone: "error"
      });
    } finally {
      setCreatingShift(false);
    }
  };

  const handleSaveCoordinators = async () => {
    if (!selectedId || !isAdmin) return;
    if (isEventEnded(selectedEvent)) {
      toast({ message: "Event has ended; coordinators cannot be modified.", tone: "warning" });
      return;
    }
    setSavingCoords(true);
    try {
      await apiFetch(`/events/${selectedId}`, {
        method: "PUT",
        body: JSON.stringify({ coordinator_ids: editCoordIds })
      });
      toast({ message: "Assigned coordinators updated.", tone: "success" });
      await loadEvents();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to update coordinators.",
        tone: "error"
      });
    } finally {
      setSavingCoords(false);
    }
  };

  const toggleCoordId = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const renderCoordinatorPicker = (
    selectedIds: string[],
    onToggle: (coordinatorId: string) => void,
    disabled = false
  ) =>
    coordinators.length === 0 ? (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        No approved coordinators yet. Add one under Volunteers → Add Coordinator.
      </p>
    ) : (
      <div className="flex flex-wrap gap-2">
        {coordinators.map((c) => {
          const active = selectedIds.includes(c.id);
          return (
            <label
              key={c.id}
              title={`${c.full_name} (${c.email})`}
              className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                disabled ? "pointer-events-none opacity-60" : ""
              } ${
                active
                  ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <input
                type="checkbox"
                disabled={disabled}
                checked={active}
                onChange={() => onToggle(c.id)}
                className="accent-teal-600"
              />
              <span className="truncate">{c.full_name} ({c.email})</span>
            </label>
          );
        })}
      </div>
    );

  const showFieldError = (key: string) =>
    (submitAttempted || touchedFields[key]) ? eventValidation.errors[key] : undefined;

  const totalPages = Math.max(1, Math.ceil(totalEvents / PAGE_SIZE));
  const selectedEnded = isEventEnded(selectedEvent);

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Operations & Lifecycle"
          title="Events, Applications & Matching"
          subtitle="Manage event lifecycle tabs, shifts, volunteer reviews, and cover media in IST."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/attendance"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ClipboardCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" /> Take Attendance
              </Link>
              <Link
                to="/scanner"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" /> QR Scanner
              </Link>
              {isAdmin && (
                <Button type="button" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" /> Create Event
                </Button>
              )}
            </div>
          }
        />

        {/* 5 Lifecycle Tabs + Search, IST Date Range & Sort */}
        <section className="glass-card min-w-0 space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <div role="tablist" aria-label="Event lifecycle tabs" className="flex flex-wrap gap-2">
              {EVENT_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-teal-700 text-white shadow-sm"
                        : "border border-slate-200 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {formatIndianNumber(totalEvents)} {totalEvents === 1 ? "event" : "events"}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(searchInput);
              setPage(1);
            }}
            className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
          >
            <div className="min-w-0 lg:col-span-4">
              <Label htmlFor="events-search">Search Events</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="events-search"
                  value={searchInput}
                  maxLength={100}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Title, cause, or city..."
                  className="pl-9"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-2">
              <Label htmlFor="events-date-from">From (IST)</Label>
              <Input
                id="events-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="min-w-0 lg:col-span-2">
              <Label htmlFor="events-date-to">To (IST)</Label>
              <Input
                id="events-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="min-w-0 lg:col-span-2">
              <Label htmlFor="events-sort">Sort By</Label>
              <Select
                value={sortBy}
                items={SORT_OPTIONS}
                onValueChange={(v) => {
                  if (v) {
                    setSortBy(v as SortOption);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger id="events-sort" aria-label="Sort events">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2 lg:col-span-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 flex-1"
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              >
                {sortDir === "asc" ? "Asc ↑" : "Desc ↓"}
              </Button>
              <Button type="submit" size="sm" className="h-10 flex-1">
                Apply
              </Button>
            </div>
          </form>

          {/* Events Table & Mobile Cards */}
          {loadingList ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title={`No ${activeTab} events found`}
              description="Try clearing search/date filters or switching lifecycle tabs."
            />
          ) : (
            <>
              {/* Mobile Cards (<768px) */}
              <div className="space-y-3 md:hidden">
                {events.map((ev) => {
                  const ended = isEventEnded(ev);
                  const coverSrc = resolveCoverUrl(ev);
                  const isSelected = selectedId === ev.id;
                  const regs = ev.stats?.registrations_count ?? ev.approved_count;
                  const confirmed = ev.stats?.confirmed_count ?? ev.approved_count;
                  const checkedIn = ev.stats?.checked_in_count ?? 0;
                  const hours = ev.stats?.verified_hours ?? 0;

                  return (
                    <div
                      key={ev.id}
                      className={`space-y-3 rounded-xl border p-4 text-xs transition ${
                        isSelected
                          ? "border-teal-600 bg-teal-50/40 dark:border-teal-500 dark:bg-teal-950/30"
                          : "border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {coverSrc ? (
                          <img
                            src={coverSrc}
                            alt={ev.title}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                            <Calendar className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <CauseBadge cause={ev.cause} size="sm" />
                            <StatusBadge value={ev.status} />
                          </div>
                          <h3 title={ev.title} className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {ev.title}
                          </h3>
                          <p title={`${ev.city} · ${ev.address}`} className="truncate text-slate-500 dark:text-slate-400">
                            {ev.city} · {ev.address}
                          </p>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {formatIndianTimeRange(ev.start_at, ev.end_at)} IST
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950/60">
                        <div>Registrations: <strong>{formatIndianNumber(regs)}</strong></div>
                        <div>Confirmed: <strong>{formatIndianNumber(confirmed)}/{formatIndianNumber(ev.volunteers_needed)}</strong></div>
                        <div>Checked-In: <strong>{formatIndianNumber(checkedIn)}</strong></div>
                        <div>Verified Hrs: <strong>{hours.toFixed(1)}h</strong></div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          onClick={() => setSelectedId(ev.id)}
                        >
                          {isSelected ? "Selected" : "Manage Workspace"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={ended}
                          onClick={() => openEditModal(ev)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          {ended ? "Event Ended" : "Edit"}
                        </Button>
                        {ev.status === "draft" && (
                          <Button
                            type="button"
                            size="sm"
                            loading={statusBusyId === ev.id}
                            onClick={() => handleStatusChange(ev, "open")}
                          >
                            <Rocket className="h-3.5 w-3.5" /> Publish
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>=768px) */}
              <div className="hidden max-w-full overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-3 pr-3 font-semibold">Event</th>
                      <th className="py-3 pr-3 font-semibold">Schedule (IST)</th>
                      <th className="py-3 pr-3 font-semibold">Metrics</th>
                      <th className="py-3 pr-3 font-semibold">Status</th>
                      <th className="py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {events.map((ev) => {
                      const ended = isEventEnded(ev);
                      const coverSrc = resolveCoverUrl(ev);
                      const isSelected = selectedId === ev.id;
                      const regs = ev.stats?.registrations_count ?? ev.approved_count;
                      const confirmed = ev.stats?.confirmed_count ?? ev.approved_count;
                      const checkedIn = ev.stats?.checked_in_count ?? 0;
                      const hours = ev.stats?.verified_hours ?? 0;

                      return (
                        <tr
                          key={ev.id}
                          className={`transition-colors ${
                            isSelected
                              ? "bg-teal-50/50 dark:bg-teal-950/30"
                              : "hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                          }`}
                        >
                          <td className="max-w-[280px] py-3 pr-3 align-top">
                            <div className="flex items-start gap-2.5">
                              {coverSrc ? (
                                <img
                                  src={coverSrc}
                                  alt={ev.title}
                                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                                  <Calendar className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(ev.id)}
                                  title={ev.title}
                                  className="block max-w-full truncate text-left font-bold text-slate-900 hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-teal-400"
                                >
                                  {ev.title}
                                </button>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <CauseBadge cause={ev.cause} size="sm" />
                                  <span title={ev.city} className="max-w-[120px] truncate text-slate-500 dark:text-slate-400">
                                    {ev.city}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="max-w-[220px] py-3 pr-3 align-top">
                            <div
                              title={`${formatIndianTimeRange(ev.start_at, ev.end_at)} IST`}
                              className="truncate font-medium text-slate-800 dark:text-slate-200"
                            >
                              {formatIndianTimeRange(ev.start_at, ev.end_at)} IST
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-teal-700 dark:text-teal-400">
                              {formatRelativeIst(ev.start_at)}
                            </div>
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                title="Total registrations"
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                Reg: {formatIndianNumber(regs)}
                              </span>
                              <span
                                title="Confirmed / Volunteers needed"
                                className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                              >
                                Conf: {formatIndianNumber(confirmed)}/{formatIndianNumber(ev.volunteers_needed)}
                              </span>
                              <span
                                title="Checked-in volunteers"
                                className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                              >
                                In: {formatIndianNumber(checkedIn)}
                              </span>
                              <span
                                title="Verified attendance hours"
                                className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                              >
                                {hours.toFixed(1)} hrs
                              </span>
                            </div>
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge value={ev.status} />
                              {ended && ev.status !== "completed" && ev.status !== "cancelled" && (
                                <StatusBadge value="ended" label="Event Ended" />
                              )}
                            </div>
                          </td>

                          <td className="py-3 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant={isSelected ? "default" : "outline"}
                                onClick={() => setSelectedId(ev.id)}
                              >
                                {isSelected ? "Active" : "Manage"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={ended}
                                title={ended ? "Event has ended and cannot be edited" : "Edit event"}
                                onClick={() => openEditModal(ev)}
                              >
                                <Edit3 className="h-3 w-3" />
                                {ended ? "Event Ended" : "Edit"}
                              </Button>
                              {ev.status === "draft" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={statusBusyId === ev.id}
                                  onClick={() => handleStatusChange(ev, "open")}
                                >
                                  <Rocket className="h-3 w-3" />
                                  Publish
                                </Button>
                              )}
                              {!ended && ev.status !== "draft" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  loading={statusBusyId === ev.id}
                                  className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                  onClick={() => handleStatusChange(ev, "cancelled")}
                                >
                                  Cancel
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Selected Event Workspace */}
        {selectedEvent && (
          <div className="space-y-6">
            {selectedEnded && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <span>
                  <strong>Event Ended:</strong> {selectedEvent.title} is {selectedEvent.status}. Editing, shift creation, and application approvals are locked.
                </span>
                <StatusBadge value="ended" label="Event Ended" />
              </div>
            )}

            {isAdmin && (
              <section className="glass-card min-w-0 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 title={selectedEvent.title} className="truncate text-sm font-bold">
                      Assigned Coordinators for {selectedEvent.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assigned coordinators can manage shifts, attendance, and applications for this event.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingCoords || selectedEnded}
                    loading={savingCoords}
                    onClick={handleSaveCoordinators}
                  >
                    {selectedEnded ? "Event Ended" : "Save Coordinators"}
                  </Button>
                </div>
                <div className="mt-3">
                  {renderCoordinatorPicker(
                    editCoordIds,
                    (cid) => setEditCoordIds((prev) => toggleCoordId(prev, cid)),
                    selectedEnded
                  )}
                </div>
              </section>
            )}

            <div className="grid min-w-0 gap-6 lg:grid-cols-2">
              {/* Applications & Shift Manager */}
              <section className="glass-card min-w-0 p-4 sm:p-6">
                <CardHeader className="flex flex-row items-center justify-between gap-2 p-0 pb-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span>
                      Applications ({selectedEvent.approved_count}/{selectedEvent.volunteers_needed})
                    </span>
                  </CardTitle>
                  <StatusBadge value={selectedEvent.status} />
                </CardHeader>
                <CardContent className="space-y-4 p-0">
                  {loadingWorkspace ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full rounded-xl" />
                      <Skeleton className="h-14 w-full rounded-xl" />
                    </div>
                  ) : apps.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No applications yet.</p>
                  ) : (
                    <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                      {apps.map((app) => {
                        const volName = app.volunteer?.full_name || app.volunteer_id;
                        const volSub = `${app.volunteer?.city || "City N/A"} · ${app.volunteer?.skills.join(", ") || "No skills"}`;
                        return (
                          <div
                            key={app.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div title={volName} className="truncate font-semibold">
                                {volName}
                              </div>
                              <div title={volSub} className="truncate text-slate-500 dark:text-slate-400">
                                {volSub}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <StatusBadge value={app.status} />
                              {app.status === "pending" && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={selectedEnded}
                                    className="h-7 bg-emerald-700 px-2.5 text-[11px] text-white hover:bg-emerald-800"
                                    onClick={() => handleReviewApp(app.id, "approved")}
                                  >
                                    {selectedEnded ? "Event Ended" : "Approve"}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    disabled={selectedEnded}
                                    className="h-7 px-2.5 text-[11px]"
                                    onClick={() => handleReviewApp(app.id, "rejected")}
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Shift Manager */}
                  <div className="border-t border-slate-200/80 pt-4 dark:border-slate-800">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-bold">Event Shifts ({shifts.length})</h3>
                      {selectedEnded && <StatusBadge value="ended" label="Event Ended" />}
                    </div>
                    <div className="space-y-2">
                      {shifts.map((sh) => (
                        <div
                          key={sh.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/60 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                        >
                          <div className="min-w-0 flex-1">
                            <div title={sh.title} className="truncate font-semibold">
                              {sh.title}
                            </div>
                            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {formatIndianTimeRange(sh.start_at, sh.end_at)} IST
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {sh.status && <StatusBadge value={sh.status} />}
                            <span className="font-semibold tabular-nums">
                              {sh.assigned_count}/{sh.capacity}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleCreateShift} noValidate className="mt-3 space-y-2">
                      <FieldLabelWithCounter
                        htmlFor="shift-title-input"
                        label="Add Shift"
                        requiredMark
                        current={shiftTitle.trim().length}
                        max={VALIDATION_LIMITS.shiftTitleMax}
                      />
                      <div className="grid gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <Input
                            id="shift-title-input"
                            required
                            disabled={selectedEnded}
                            maxLength={VALIDATION_LIMITS.shiftTitleMax}
                            value={shiftTitle}
                            error={Boolean(shiftTouched && shiftValidation.errors.title)}
                            onChange={(e) => setShiftTitle(e.target.value)}
                            onBlur={() => setShiftTouched(true)}
                            placeholder="Shift title (e.g. Morning Registration)"
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            aria-label="Shift capacity"
                            type="number"
                            disabled={selectedEnded}
                            min={1}
                            max={1000}
                            required
                            value={shiftCap}
                            error={Boolean(shiftTouched && shiftValidation.errors.capacity)}
                            onChange={(e) => setShiftCap(Number(e.target.value))}
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Button
                            type="submit"
                            size="sm"
                            loading={creatingShift}
                            disabled={selectedEnded || !shiftValidation.valid}
                            className="h-9 w-full"
                          >
                            {selectedEnded ? "Event Ended" : "Add Shift"}
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          aria-label="Shift start time"
                          type="datetime-local"
                          disabled={selectedEnded}
                          value={shiftStart}
                          onChange={(e) => setShiftStart(e.target.value)}
                          className="h-9 font-mono text-xs"
                        />
                        <Input
                          aria-label="Shift end time"
                          type="datetime-local"
                          disabled={selectedEnded}
                          value={shiftEnd}
                          onChange={(e) => setShiftEnd(e.target.value)}
                          className="h-9 font-mono text-xs"
                        />
                      </div>
                      {shiftTouched && (shiftValidation.errors.title || shiftValidation.errors.schedule || shiftValidation.errors.capacity) && (
                        <p className="text-[11px] font-medium text-destructive">
                          {shiftValidation.errors.title || shiftValidation.errors.schedule || shiftValidation.errors.capacity}
                        </p>
                      )}
                    </form>
                  </div>
                </CardContent>
              </section>

              {/* Auto-Suggested Volunteer Matching */}
              <section className="glass-card min-w-0 p-4 sm:p-6">
                <CardHeader className="p-0 pb-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    Auto-Suggested Volunteers
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 p-0">
                  {loadingWorkspace ? (
                    <div className="space-y-2">
                      <Skeleton className="h-16 w-full rounded-xl" />
                      <Skeleton className="h-16 w-full rounded-xl" />
                    </div>
                  ) : suggestions.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No matching volunteers found for required skills &amp; proximity yet.
                    </p>
                  ) : (
                    suggestions.map((s) => (
                      <div
                        key={s.volunteer_id}
                        className="rounded-xl border border-slate-200/80 bg-white/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div title={s.full_name} className="truncate font-semibold">
                            {s.full_name}
                          </div>
                          <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                            {s.match_score}% match
                          </span>
                        </div>
                        <div className="mt-1 truncate text-slate-500 dark:text-slate-400">
                          {s.city} · {s.distance_km !== null ? `${s.distance_km} km away` : "Distance N/A"} ·{" "}
                          {s.availability_match ? "Availability matches" : "Check availability"}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {s.matched_skills.map((mk) => (
                            <span
                              key={mk}
                              className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              ✓ {mk}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </section>
            </div>
          </div>
        )}

        {/* Create / Edit Event Modal with BlinkitLocationPicker & Zod validation */}
        {modalMode && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-modal-title"
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
          >
            <div className="mx-auto my-4 max-w-3xl">
              <div className="glass-card overflow-hidden bg-white dark:bg-slate-900">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                  <h2 id="event-modal-title" className="text-base font-bold">
                    {modalMode === "create"
                      ? "Create Volunteer Opportunity"
                      : `Edit Event: ${editingEvent?.title || ""}`}
                  </h2>
                  <button
                    type="button"
                    aria-label="Close modal"
                    onClick={closeModal}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmitEvent("open");
                  }}
                  noValidate
                  className="space-y-4 p-6"
                >
                  <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <FieldLabelWithCounter
                        htmlFor="ev-modal-title"
                        label="Event Title"
                        requiredMark
                        current={sanitizeText(formState.title).length}
                        max={VALIDATION_LIMITS.eventTitleMax}
                      />
                      <Input
                        id="ev-modal-title"
                        required
                        maxLength={VALIDATION_LIMITS.eventTitleMax}
                        error={Boolean(showFieldError("title"))}
                        value={formState.title}
                        onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                        onBlur={() => setTouchedFields((p) => ({ ...p, title: true }))}
                        placeholder="e.g. Weekend Lake Cleanup Drive"
                      />
                      {showFieldError("title") && (
                        <p className="mt-1 text-[11px] font-medium text-destructive">
                          {showFieldError("title")}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <FieldLabelWithCounter
                        htmlFor="ev-modal-cause"
                        label="Cause"
                        requiredMark
                        current={sanitizeText(formState.cause).length}
                        max={VALIDATION_LIMITS.causeMax}
                      />
                      <Input
                        id="ev-modal-cause"
                        list="cause-suggestions-list"
                        required
                        maxLength={VALIDATION_LIMITS.causeMax}
                        error={Boolean(showFieldError("cause"))}
                        value={formState.cause}
                        onChange={(e) => setFormState((p) => ({ ...p, cause: e.target.value }))}
                        onBlur={() => setTouchedFields((p) => ({ ...p, cause: true }))}
                        placeholder="Education"
                      />
                      <datalist id="cause-suggestions-list">
                        {CAUSE_OPTIONS.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                      {showFieldError("cause") && (
                        <p className="mt-1 text-[11px] font-medium text-destructive">
                          {showFieldError("cause")}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <Label htmlFor="ev-modal-start" requiredMark>
                        Start Date &amp; Time (IST)
                      </Label>
                      <Input
                        id="ev-modal-start"
                        type="datetime-local"
                        required
                        className="font-mono text-xs"
                        value={formState.startAt}
                        onChange={(e) => setFormState((p) => ({ ...p, startAt: e.target.value }))}
                        onBlur={() => setTouchedFields((p) => ({ ...p, schedule: true }))}
                      />
                    </div>

                    <div className="min-w-0">
                      <Label htmlFor="ev-modal-end" requiredMark>
                        End Date &amp; Time (IST)
                      </Label>
                      <Input
                        id="ev-modal-end"
                        type="datetime-local"
                        required
                        className="font-mono text-xs"
                        error={Boolean(showFieldError("schedule"))}
                        value={formState.endAt}
                        onChange={(e) => setFormState((p) => ({ ...p, endAt: e.target.value }))}
                        onBlur={() => setTouchedFields((p) => ({ ...p, schedule: true }))}
                      />
                      {showFieldError("schedule") && (
                        <p className="mt-1 text-[11px] font-medium text-destructive">
                          {showFieldError("schedule")}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <Label htmlFor="ev-modal-needed" requiredMark>
                        Volunteers Needed
                      </Label>
                      <Input
                        id="ev-modal-needed"
                        type="number"
                        min={VALIDATION_LIMITS.volunteersNeededMin}
                        max={VALIDATION_LIMITS.volunteersNeededMax}
                        required
                        error={Boolean(showFieldError("volunteersNeeded"))}
                        value={formState.volunteersNeeded}
                        onChange={(e) =>
                          setFormState((p) => ({ ...p, volunteersNeeded: Number(e.target.value) }))
                        }
                        onBlur={() => setTouchedFields((p) => ({ ...p, volunteersNeeded: true }))}
                      />
                      {showFieldError("volunteersNeeded") && (
                        <p className="mt-1 text-[11px] font-medium text-destructive">
                          {showFieldError("volunteersNeeded")}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <FieldLabelWithCounter
                        htmlFor="ev-modal-address"
                        label="Formatted Venue Address"
                        requiredMark
                        current={sanitizeText(formState.address).length}
                        max={VALIDATION_LIMITS.addressMax}
                      />
                      <Input
                        id="ev-modal-address"
                        required
                        maxLength={VALIDATION_LIMITS.addressMax}
                        error={Boolean(showFieldError("address"))}
                        value={formState.address}
                        onChange={(e) => setFormState((p) => ({ ...p, address: e.target.value }))}
                        onBlur={() => setTouchedFields((p) => ({ ...p, address: true }))}
                        placeholder="Auto-filled from map pin or enter street/landmark"
                      />
                      {showFieldError("address") && (
                        <p className="mt-1 text-[11px] font-medium text-destructive">
                          {showFieldError("address")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Blinkit-style Location Picker with structured fields */}
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <BlinkitLocationPicker
                      lat={formState.lat}
                      lng={formState.lng}
                      showStructuredFields
                      label="Venue Pin & Structured Address"
                      address={{
                        house_building: formState.house_building,
                        street: formState.street,
                        area: formState.area,
                        landmark: formState.landmark,
                        city: formState.city,
                        state: formState.state,
                        pincode: formState.pincode
                      }}
                      onChange={(la, ln) => setFormState((p) => ({ ...p, lat: la, lng: ln }))}
                      onAddressChange={handleLocationAddressChange}
                    />
                    {(showFieldError("city") || showFieldError("pincode")) && (
                      <div className="mt-2 space-y-1 text-[11px] font-medium text-destructive">
                        {showFieldError("city") && <p>{showFieldError("city")}</p>}
                        {showFieldError("pincode") && <p>{showFieldError("pincode")}</p>}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <ChipInput
                      id="ev-modal-skills"
                      label="Required Skills"
                      values={formState.requiredSkills}
                      onChange={(next) => {
                        setFormState((p) => ({ ...p, requiredSkills: next }));
                        setTouchedFields((p) => ({ ...p, skills: true }));
                      }}
                      suggestions={SKILL_SUGGESTIONS}
                      maxItems={VALIDATION_LIMITS.maxSkills}
                      maxItemLength={VALIDATION_LIMITS.maxSkillLen}
                      allowCustom
                      error={
                        showFieldError("skills") ||
                        parseAndValidateTagList(
                          formState.requiredSkills,
                          "skills",
                          VALIDATION_LIMITS.maxSkills,
                          VALIDATION_LIMITS.maxSkillLen
                        ).error ||
                        undefined
                      }
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabelWithCounter
                      htmlFor="ev-modal-desc"
                      label="Event Description"
                      requiredMark
                      current={sanitizeText(formState.description).length}
                      max={VALIDATION_LIMITS.eventDescMax}
                    />
                    <Textarea
                      id="ev-modal-desc"
                      required
                      rows={3}
                      maxLength={VALIDATION_LIMITS.eventDescMax}
                      error={Boolean(showFieldError("description"))}
                      value={formState.description}
                      onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                      onBlur={() => setTouchedFields((p) => ({ ...p, description: true }))}
                      placeholder="Describe volunteer tasks, reporting point, and safety gear..."
                    />
                    {showFieldError("description") && (
                      <p className="mt-1 text-[11px] font-medium text-destructive">
                        {showFieldError("description")}
                      </p>
                    )}
                  </div>

                  {/* Cover Image Upload (<= 5MB PNG/JPG/WebP) */}
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Label htmlFor="ev-cover-upload" className="mb-0">
                          Event Cover Image (Optional)
                        </Label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          PNG, JPG, or WebP up to 5 MB.
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800">
                        <ImagePlus className="h-3.5 w-3.5 text-teal-600" />
                        {coverFile ? "Change Image" : "Upload Cover"}
                        <input
                          id="ev-cover-upload"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleCoverSelect}
                        />
                      </label>
                    </div>
                    {coverPreview && (
                      <img
                        src={coverPreview}
                        alt="Cover preview"
                        className="h-32 w-full rounded-lg object-cover"
                      />
                    )}
                    {coverError && (
                      <p className="text-[11px] font-medium text-destructive">{coverError}</p>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Assign Coordinators (Optional)
                      </div>
                      {renderCoordinatorPicker(formState.coordinatorIds, (cid) =>
                        setFormState((p) => ({
                          ...p,
                          coordinatorIds: toggleCoordId(p.coordinatorIds, cid)
                        }))
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <Button type="button" variant="outline" onClick={closeModal}>
                      Cancel
                    </Button>
                    {modalMode === "create" && (
                      <Button
                        type="button"
                        variant="secondary"
                        loading={submittingEvent}
                        disabled={!eventValidation.valid || Boolean(coverError) || submittingEvent}
                        onClick={() => handleSubmitEvent("draft")}
                      >
                        Save as Draft
                      </Button>
                    )}
                    <Button
                      type="submit"
                      loading={submittingEvent}
                      disabled={!eventValidation.valid || Boolean(coverError) || submittingEvent}
                    >
                      {modalMode === "create"
                        ? "Publish Event & Notify Nearby Volunteers"
                        : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
