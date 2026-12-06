import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  CheckCircle2,
  Megaphone,
  Pin,
  Radio,
  Send,
  Users
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDateTime, formatIndianNumber } from "../../lib/formatters";
import {
  validateAnnouncementForm,
  validateBulkCommunicationForm,
  validateEmergencyCalloutForm
} from "../../lib/validation";
import { EventItem } from "../../types";

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  scope: "global" | "event";
  event_id: string | null;
  target_role: string;
  pinned: boolean;
  author_name: string;
  created_at: string;
}

interface EmergencyCalloutItem {
  id: string;
  title: string;
  message: string;
  urgency: string;
  radius_km: number;
  required_skills: string[];
  notified_count: number;
  responded_count: number;
  user_responded: boolean;
  created_at: string;
}

const SCOPE_OPTIONS = [
  { value: "global", label: "Global NGO Announcement" },
  { value: "event", label: "Event-Scoped Announcement" }
];

const AUDIENCE_OPTIONS = [
  { value: "all", label: "Audience: All Roles" },
  { value: "volunteer", label: "Audience: Volunteers" },
  { value: "coordinator", label: "Audience: Coordinators" }
];

const URGENCY_OPTIONS = [
  { value: "critical", label: "Critical Urgency" },
  { value: "high", label: "High Urgency" }
];

const BULK_ROLE_OPTIONS = [
  { value: "any", label: "Any Role" },
  { value: "volunteer", label: "Volunteers" },
  { value: "coordinator", label: "Coordinators" }
];

const BULK_STATUS_OPTIONS = [
  { value: "any", label: "Any Status" },
  { value: "approved", label: "Approved Only" },
  { value: "pending", label: "Pending Review" }
];

const CHANNEL_LABELS: Record<"in_app" | "email" | "sms", string> = {
  in_app: "In-App Notification",
  email: "Email",
  sms: "SMS"
};

export function CommunicationsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const isAdmin = user?.role === "admin";
  const isStaff = user?.role === "admin" || user?.role === "coordinator";

  const [tab, setTab] = useState<"announcements" | "emergency" | "bulk">("announcements");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [callouts, setCallouts] = useState<EmergencyCalloutItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Announcement composer state
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annScope, setAnnScope] = useState<"global" | "event">(isAdmin ? "global" : "event");
  const [annEventId, setAnnEventId] = useState("");
  const [annTargetRole, setAnnTargetRole] = useState("all");
  const [annPinned, setAnnPinned] = useState(false);
  const [submittingAnn, setSubmittingAnn] = useState(false);

  // Bulk communication state
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkBody, setBulkBody] = useState("");
  const [bulkRole, setBulkRole] = useState("volunteer");
  const [bulkStatus, setBulkStatus] = useState("approved");
  const [bulkCity, setBulkCity] = useState("");
  const [bulkSkill, setBulkSkill] = useState("");
  const [bulkChannels, setBulkChannels] = useState<string[]>(["in_app", "email"]);
  const [submittingBulk, setSubmittingBulk] = useState(false);

  // Emergency callout composer state
  const [emTitle, setEmTitle] = useState("");
  const [emMessage, setEmMessage] = useState("");
  const [emUrgency, setEmUrgency] = useState("critical");
  const [emCity, setEmCity] = useState("New Delhi");
  const [emRadius, setEmRadius] = useState(25);
  const [emSkills, setEmSkills] = useState("first_aid, logistics");
  const [submittingEmergency, setSubmittingEmergency] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [annRes, emRes] = await Promise.all([
        apiFetch<{ items: AnnouncementItem[] }>("/announcements"),
        apiFetch<{ items: EmergencyCalloutItem[] }>("/communications/emergency-callouts")
      ]);
      setAnnouncements(annRes.items);
      setCallouts(emRes.items);

      if (isStaff) {
        const evUrl = user?.role === "coordinator" ? "/events?assigned_only=true" : "/events";
        const evRes = await apiFetch<{ items: EventItem[] }>(evUrl);
        setEvents(evRes.items);
        setAnnEventId((prev) => prev || evRes.items[0]?.id || "");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load communications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAnnScope(isAdmin ? "global" : "event");
    loadData();
  }, [user?.id, user?.role]);

  const pinnedCount = useMemo(() => announcements.filter((a) => a.pinned).length, [announcements]);

  const eventOptions = useMemo(
    () => events.map((ev) => ({ value: ev.id, label: `${ev.title} (${ev.city})` })),
    [events]
  );

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const effectiveScope = isAdmin ? annScope : "event";
    const check = validateAnnouncementForm({
      title: annTitle,
      body: annBody,
      scope: effectiveScope,
      eventId: annEventId
    });
    if (!check.valid) {
      setError(check.firstError);
      return;
    }

    setSubmittingAnn(true);
    try {
      await apiFetch("/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: annTitle.trim(),
          body: annBody.trim(),
          scope: effectiveScope,
          event_id: effectiveScope === "event" ? annEventId.trim() : null,
          target_role: annTargetRole,
          pinned: annPinned
        })
      });
      setAnnTitle("");
      setAnnBody("");
      setAnnPinned(false);
      setNotice("Announcement published.");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to publish announcement.");
    } finally {
      setSubmittingAnn(false);
    }
  };

  const handleBulkSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const check = validateBulkCommunicationForm({
      subject: bulkSubject,
      body: bulkBody,
      channels: bulkChannels
    });
    if (!check.valid) {
      setError(check.firstError);
      return;
    }

    setSubmittingBulk(true);
    try {
      const counts = await apiFetch<{ recipients: number; email: number; sms: number; in_app: number }>(
        "/communications/bulk",
        {
          method: "POST",
          body: JSON.stringify({
            subject: bulkSubject.trim(),
            body: bulkBody.trim(),
            role: bulkRole === "any" ? null : bulkRole,
            status_filter: bulkStatus === "any" ? null : bulkStatus,
            city: bulkCity.trim() || null,
            skill: bulkSkill.trim() || null,
            channels: bulkChannels
          })
        }
      );
      setNotice(
        `Bulk dispatch finished: ${counts.recipients} matched (${counts.email} email, ${counts.sms} SMS, ${counts.in_app} in-app).`
      );
      setBulkSubject("");
      setBulkBody("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Bulk send failed.");
    } finally {
      setSubmittingBulk(false);
    }
  };

  const handleCreateEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const check = validateEmergencyCalloutForm({
      title: emTitle,
      message: emMessage,
      urgency: emUrgency,
      radiusKm: Number(emRadius)
    });
    if (!check.valid) {
      setError(check.firstError);
      return;
    }

    setSubmittingEmergency(true);
    try {
      const created = await apiFetch<{ notified_count: number }>("/communications/emergency-callout", {
        method: "POST",
        body: JSON.stringify({
          title: emTitle.trim(),
          message: emMessage.trim(),
          urgency: emUrgency,
          city: emCity.trim(),
          radius_km: Number(emRadius),
          required_skills: emSkills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        })
      });
      setEmTitle("");
      setEmMessage("");
      setNotice(`Emergency call-out broadcast sent to ${created.notified_count} nearby matching volunteer(s).`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to broadcast emergency call-out.");
    } finally {
      setSubmittingEmergency(false);
    }
  };

  const handleRespondCallout = async (id: string) => {
    setError("");
    setNotice("");
    setRespondingId(id);
    try {
      const res = await apiFetch<{ message: string }>(`/communications/emergency-callouts/${id}/respond`, {
        method: "POST"
      });
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to record response.");
    } finally {
      setRespondingId(null);
    }
  };

  const toggleBulkChannel = (ch: string) => {
    setBulkChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Communications Hub"
          title={t("pages.communicationsTitle")}
          subtitle={t("pages.communicationsSubtitle")}
        />

        {/* KPI Overview */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Announcements"
            value={announcements.length}
            hint="Active notices for your scope"
            icon={<Megaphone className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
          />
          <StatCard
            label="Pinned Notices"
            value={pinnedCount}
            hint="Priority operational updates"
            icon={<Pin className="h-4 w-4 text-ember-600 dark:text-ember-400" />}
            tone="ember"
            delay={0.05}
          />
          <StatCard
            label="Emergency Call-Outs"
            value={callouts.length}
            hint="Rapid response broadcasts"
            icon={<Radio className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
            tone="slate"
            delay={0.1}
          />
        </div>

        {/* Accessible Tablist */}
        <div
          role="tablist"
          aria-label="Communication channels"
          className="inline-flex max-w-full flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80"
        >
          <button
            type="button"
            role="tab"
            id="tab-announcements"
            aria-selected={tab === "announcements"}
            aria-controls="panel-announcements"
            onClick={() => {
              setTab("announcements");
              setError("");
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              tab === "announcements"
                ? "bg-teal-700 text-white shadow-sm"
                : "text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Announcements ({formatIndianNumber(announcements.length)})
          </button>

          <button
            type="button"
            role="tab"
            id="tab-emergency"
            aria-selected={tab === "emergency"}
            aria-controls="panel-emergency"
            onClick={() => {
              setTab("emergency");
              setError("");
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 ${
              tab === "emergency"
                ? "bg-rose-700 text-white shadow-sm"
                : "text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Emergency Call-Outs ({formatIndianNumber(callouts.length)})
          </button>

          {isAdmin && (
            <button
              type="button"
              role="tab"
              id="tab-bulk"
              aria-selected={tab === "bulk"}
              aria-controls="panel-bulk"
              onClick={() => {
                setTab("bulk");
                setError("");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                tab === "bulk"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Bulk Email / SMS
            </button>
          )}
        </div>

        {notice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="break-words">{notice}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {/* Announcements Tab */}
        {tab === "announcements" && (
          <div id="panel-announcements" role="tabpanel" aria-labelledby="tab-announcements" className="grid gap-6 lg:grid-cols-3">
            <div className={`space-y-3 ${isStaff ? "lg:col-span-2" : "lg:col-span-3"}`}>
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-32 w-full rounded-2xl" />
                  <Skeleton className="h-32 w-full rounded-2xl" />
                </div>
              ) : announcements.length === 0 ? (
                <EmptyState
                  icon={<Megaphone className="h-5 w-5" />}
                  title="No announcements yet"
                  description="Global NGO broadcasts and event coordinator notices will appear here."
                />
              ) : (
                <StaggerList className="space-y-3">
                  {announcements.map((a) => (
                    <StaggerItem key={a.id}>
                      <Card
                        className={
                          a.pinned
                            ? "border-amber-300/90 bg-amber-50/30 dark:border-amber-800/70 dark:bg-amber-950/10"
                            : undefined
                        }
                      >
                        <CardContent className="space-y-2.5 p-5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                              <Megaphone className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                              <h3 className="break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                                {a.title}
                              </h3>
                              {a.pinned && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                  <Pin className="h-3 w-3" /> Pinned
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                                {a.scope}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {a.target_role === "all" ? "All roles" : a.target_role}
                              </span>
                            </div>
                          </div>

                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                            {a.body}
                          </p>

                          <div className="pt-1 text-xs text-slate-500 dark:text-slate-400">
                            Posted by <span className="font-medium text-slate-700 dark:text-slate-200">{a.author_name}</span> ·{" "}
                            {formatIndianDateTime(a.created_at)}
                          </div>
                        </CardContent>
                      </Card>
                    </StaggerItem>
                  ))}
                </StaggerList>
              )}
            </div>

            {isStaff && (
              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="text-base">Post Announcement</CardTitle>
                  <CardDescription>Share briefings with volunteers or event teams.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateAnnouncement} noValidate className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="ann-title" requiredMark>
                        Title
                      </Label>
                      <Input
                        id="ann-title"
                        value={annTitle}
                        maxLength={140}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="Announcement title"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="ann-body" requiredMark>
                        Message
                      </Label>
                      <Textarea
                        id="ann-body"
                        rows={4}
                        maxLength={2000}
                        value={annBody}
                        onChange={(e) => setAnnBody(e.target.value)}
                        placeholder="Write clear instructions for volunteers or coordinators..."
                      />
                    </div>

                    {isAdmin && (
                      <div className="space-y-1.5">
                        <Label htmlFor="ann-scope">Scope</Label>
                        <Select
                          value={annScope}
                          items={SCOPE_OPTIONS}
                          onValueChange={(value) => {
                            if (value === "global" || value === "event") setAnnScope(value);
                          }}
                        >
                          <SelectTrigger id="ann-scope" aria-label="Announcement scope">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SCOPE_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {(annScope === "event" || !isAdmin) && (
                      <div className="space-y-1.5">
                        <Label htmlFor="ann-event" requiredMark>
                          Event
                        </Label>
                        <Select
                          value={annEventId}
                          items={eventOptions}
                          onValueChange={(value) => {
                            if (value !== null) setAnnEventId(value);
                          }}
                        >
                          <SelectTrigger id="ann-event" aria-label="Target event" disabled={events.length === 0}>
                            <SelectValue placeholder={events.length === 0 ? "No assigned events" : "Select an event"} />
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
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="ann-audience">Audience</Label>
                      <Select
                        value={annTargetRole}
                        items={AUDIENCE_OPTIONS}
                        onValueChange={(value) => {
                          if (value !== null) setAnnTargetRole(value);
                        }}
                      >
                        <SelectTrigger id="ann-audience" aria-label="Target audience">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {AUDIENCE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        id="ann-pin"
                        type="checkbox"
                        checked={annPinned}
                        onChange={(e) => setAnnPinned(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <Label htmlFor="ann-pin" className="cursor-pointer font-medium">
                        Pin announcement to top
                      </Label>
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      loading={submittingAnn}
                      disabled={(annScope === "event" || !isAdmin) && events.length === 0}
                    >
                      Publish Announcement
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Emergency Call-Outs Tab */}
        {tab === "emergency" && (
          <div id="panel-emergency" role="tabpanel" aria-labelledby="tab-emergency" className="grid gap-6 lg:grid-cols-3">
            <div className={`space-y-3 ${isAdmin ? "lg:col-span-2" : "lg:col-span-3"}`}>
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-36 w-full rounded-2xl" />
                  <Skeleton className="h-36 w-full rounded-2xl" />
                </div>
              ) : callouts.length === 0 ? (
                <EmptyState
                  icon={<Radio className="h-5 w-5" />}
                  title="No active emergency call-outs"
                  description="Rapid-response alerts for urgent relief operations will appear here when issued."
                />
              ) : (
                <StaggerList className="space-y-3">
                  {callouts.map((c) => (
                    <StaggerItem key={c.id}>
                      <Card className="border-rose-200 dark:border-rose-900/60">
                        <CardContent className="space-y-3 p-5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <Radio className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                              <h3 className="break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                                {c.title}
                              </h3>
                            </div>
                            <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-800 dark:bg-rose-900/50 dark:text-rose-200">
                              {c.urgency} · {c.radius_km} km
                            </span>
                          </div>

                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                            {c.message}
                          </p>

                          {c.required_skills.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {c.required_skills.map((sk) => (
                                <span
                                  key={sk}
                                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {sk.replace(/_/g, " ")}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                            <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5" />
                                Notified: <strong className="text-slate-800 dark:text-slate-200">{formatIndianNumber(c.notified_count)}</strong>
                              </span>
                              <span>
                                Responded: <strong className="text-slate-800 dark:text-slate-200">{formatIndianNumber(c.responded_count)}</strong>
                              </span>
                              <span>{formatIndianDateTime(c.created_at)}</span>
                            </div>

                            {user?.role === "volunteer" && (
                              <Button
                                type="button"
                                size="sm"
                                variant={c.user_responded ? "secondary" : "destructive"}
                                disabled={c.user_responded}
                                loading={respondingId === c.id}
                                onClick={() => handleRespondCallout(c.id)}
                              >
                                {c.user_responded ? "Response Recorded" : "I Can Respond"}
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </StaggerItem>
                  ))}
                </StaggerList>
              )}
            </div>

            {isAdmin && (
              <Card className="h-fit border-rose-200 dark:border-rose-900/60">
                <CardHeader>
                  <CardTitle className="text-base text-rose-700 dark:text-rose-400">
                    Broadcast Emergency Call-Out
                  </CardTitle>
                  <CardDescription>
                    Notify matching verified volunteers within a 1–100 km radius.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateEmergency} noValidate className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="em-title" requiredMark>
                        Dispatch Title
                      </Label>
                      <Input
                        id="em-title"
                        value={emTitle}
                        maxLength={140}
                        onChange={(e) => setEmTitle(e.target.value)}
                        placeholder="Urgent dispatch title"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="em-message" requiredMark>
                        Instructions
                      </Label>
                      <Textarea
                        id="em-message"
                        rows={3}
                        maxLength={2000}
                        value={emMessage}
                        onChange={(e) => setEmMessage(e.target.value)}
                        placeholder="Clear action, location, and contact instructions..."
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="em-urgency">Urgency</Label>
                        <Select
                          value={emUrgency}
                          items={URGENCY_OPTIONS}
                          onValueChange={(value) => {
                            if (value !== null) setEmUrgency(value);
                          }}
                        >
                          <SelectTrigger id="em-urgency" aria-label="Emergency urgency">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {URGENCY_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="em-radius" requiredMark>
                          Radius (km)
                        </Label>
                        <Input
                          id="em-radius"
                          type="number"
                          min={1}
                          max={100}
                          value={emRadius}
                          onChange={(e) => setEmRadius(Number(e.target.value))}
                          placeholder="Radius km"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="em-city" requiredMark>
                        City or Pincode
                      </Label>
                      <Input
                        id="em-city"
                        value={emCity}
                        onChange={(e) => setEmCity(e.target.value)}
                        placeholder="City / Pincode (e.g. New Delhi)"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="em-skills">Required Skills</Label>
                      <Input
                        id="em-skills"
                        value={emSkills}
                        onChange={(e) => setEmSkills(e.target.value)}
                        placeholder="first_aid, logistics"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="destructive"
                      className="w-full"
                      loading={submittingEmergency}
                    >
                      Send Nearby Emergency Alert
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Bulk Messaging Tab */}
        {tab === "bulk" && isAdmin && (
          <div id="panel-bulk" role="tabpanel" aria-labelledby="tab-bulk">
            <Card className="max-w-2xl">
              <CardHeader>
                <CardTitle className="text-base">Bulk Multi-Channel Messaging (Admin)</CardTitle>
                <CardDescription>
                  Target approved volunteers or coordinators across in-app, email, and SMS channels.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleBulkSend} noValidate className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-role">Target Role</Label>
                      <Select
                        value={bulkRole}
                        items={BULK_ROLE_OPTIONS}
                        onValueChange={(value) => {
                          if (value !== null) setBulkRole(value);
                        }}
                      >
                        <SelectTrigger id="bulk-role" aria-label="Filter role">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BULK_ROLE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-status">Verification Status</Label>
                      <Select
                        value={bulkStatus}
                        items={BULK_STATUS_OPTIONS}
                        onValueChange={(value) => {
                          if (value !== null) setBulkStatus(value);
                        }}
                      >
                        <SelectTrigger id="bulk-status" aria-label="Filter status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BULK_STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-city">City Filter (optional)</Label>
                      <Input
                        id="bulk-city"
                        value={bulkCity}
                        onChange={(e) => setBulkCity(e.target.value)}
                        placeholder="e.g. Bengaluru"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-skill">Skill Filter (optional)</Label>
                      <Input
                        id="bulk-skill"
                        value={bulkSkill}
                        onChange={(e) => setBulkSkill(e.target.value)}
                        placeholder="e.g. first_aid"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label requiredMark>Delivery Channels</Label>
                    <div className="flex flex-wrap gap-3">
                      {(["in_app", "email", "sms"] as const).map((ch) => {
                        const checked = bulkChannels.includes(ch);
                        return (
                          <label
                            key={ch}
                            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              checked
                                ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-200"
                                : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBulkChannel(ch)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                            />
                            {CHANNEL_LABELS[ch]}
                          </label>
                        );
                      })}
                    </div>
                    {bulkChannels.length === 0 && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">Select at least one delivery channel.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bulk-subject" requiredMark>
                      Subject
                    </Label>
                    <Input
                      id="bulk-subject"
                      value={bulkSubject}
                      maxLength={160}
                      onChange={(e) => setBulkSubject(e.target.value)}
                      placeholder="Message subject"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bulk-body" requiredMark>
                      Message Body
                    </Label>
                    <Textarea
                      id="bulk-body"
                      rows={4}
                      maxLength={4000}
                      value={bulkBody}
                      onChange={(e) => setBulkBody(e.target.value)}
                      placeholder="Write message content..."
                    />
                  </div>

                  <Button
                    type="submit"
                    loading={submittingBulk}
                    disabled={bulkChannels.length === 0}
                  >
                    <Send className="h-4 w-4" />
                    Dispatch Bulk Message
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
