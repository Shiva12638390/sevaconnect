import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, Megaphone, Pin, Radio, Send } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, MotionButton } from "../../components/motion/MotionPrimitives";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDateTime } from "../../lib/formatters";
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

export function CommunicationsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const isAdmin = user?.role === "admin";
  const isStaff = user?.role === "admin" || user?.role === "coordinator";

  const [tab, setTab] = useState<"announcements" | "emergency" | "bulk">("announcements");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [callouts, setCallouts] = useState<EmergencyCalloutItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Announcement composer state
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annScope, setAnnScope] = useState<"global" | "event">(isAdmin ? "global" : "event");
  const [annEventId, setAnnEventId] = useState("");
  const [annTargetRole, setAnnTargetRole] = useState("all");
  const [annPinned, setAnnPinned] = useState(false);

  // Bulk communication state
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkBody, setBulkBody] = useState("");
  const [bulkRole, setBulkRole] = useState("volunteer");
  const [bulkStatus, setBulkStatus] = useState("approved");
  const [bulkCity, setBulkCity] = useState("");
  const [bulkSkill, setBulkSkill] = useState("");
  const [bulkChannels, setBulkChannels] = useState<string[]>(["in_app", "email"]);

  // Emergency callout composer state
  const [emTitle, setEmTitle] = useState("");
  const [emMessage, setEmMessage] = useState("");
  const [emUrgency, setEmUrgency] = useState("critical");
  const [emCity, setEmCity] = useState("New Delhi");
  const [emRadius, setEmRadius] = useState(25);
  const [emSkills, setEmSkills] = useState("first_aid, logistics");

  const loadData = async () => {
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
        if (!annEventId && evRes.items.length > 0) {
          setAnnEventId(evRes.items[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load communications.");
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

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
    try {
      const counts = await apiFetch<{ recipients: number; email: number; sms: number; in_app: number }>(
        "/communications/bulk",
        {
          method: "POST",
          body: JSON.stringify({
            subject: bulkSubject.trim(),
            body: bulkBody.trim(),
            role: bulkRole || null,
            status_filter: bulkStatus || null,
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
    }
  };

  const handleRespondCallout = async (id: string) => {
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<{ message: string }>(`/communications/emergency-callouts/${id}/respond`, {
        method: "POST"
      });
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to record response.");
    }
  };

  const toggleBulkChannel = (ch: string) => {
    setBulkChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("pages.communicationsTitle")}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t("pages.communicationsSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab("announcements")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "announcements"
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            Announcements ({announcements.length})
          </button>
          <button
            onClick={() => setTab("emergency")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "emergency"
                ? "bg-rose-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            Emergency Call-Outs ({callouts.length})
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab("bulk")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === "bulk"
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              Bulk Email / SMS
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === "announcements" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className={`space-y-3 ${isStaff ? "lg:col-span-2" : "lg:col-span-3"}`}>
            {announcements.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No announcements yet.
              </div>
            ) : (
              announcements.map((a, idx) => (
                <AnimatedCard
                  key={a.id}
                  delay={idx * 0.04}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      <h3 className="font-bold text-sm">{a.title}</h3>
                      {a.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          <Pin className="h-2.5 w-2.5" /> Pinned
                        </span>
                      )}
                    </div>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                      {a.scope}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {a.body}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-500">
                    Posted by {a.author_name} · {formatIndianDateTime(a.created_at)}
                  </div>
                </AnimatedCard>
              ))
            )}
          </div>

          {isStaff && (
            <form
              onSubmit={handleCreateAnnouncement}
              className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="font-bold text-sm">Post Announcement</h2>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement title"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <textarea
                required
                rows={4}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write clear instructions for volunteers or coordinators..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              {isAdmin && (
                <select
                  value={annScope}
                  onChange={(e) => setAnnScope(e.target.value as "global" | "event")}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="global">Global NGO Announcement</option>
                  <option value="event">Event-Scoped Announcement</option>
                </select>
              )}
              {(annScope === "event" || !isAdmin) && (
                <select
                  required
                  value={annEventId}
                  onChange={(e) => setAnnEventId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.city})
                    </option>
                  ))}
                </select>
              )}
              <select
                value={annTargetRole}
                onChange={(e) => setAnnTargetRole(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">Audience: All Roles</option>
                <option value="volunteer">Audience: Volunteers</option>
                <option value="coordinator">Audience: Coordinators</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} />
                Pin announcement to top
              </label>
              <MotionButton
                type="submit"
                className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Publish Announcement
              </MotionButton>
            </form>
          )}
        </div>
      )}

      {tab === "emergency" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className={`space-y-3 ${isAdmin ? "lg:col-span-2" : "lg:col-span-3"}`}>
            {callouts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No active emergency call-outs.
              </div>
            ) : (
              callouts.map((c, idx) => (
                <AnimatedCard
                  key={c.id}
                  delay={idx * 0.04}
                  className="rounded-2xl border border-rose-200 bg-white p-5 dark:border-rose-900/60 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Radio className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                      <h3 className="font-bold text-sm">{c.title}</h3>
                    </div>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-800 dark:bg-rose-900/50 dark:text-rose-200">
                      {c.urgency} · {c.radius_km} km
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">{c.message}</p>
                  {c.required_skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.required_skills.map((sk) => (
                        <span key={sk} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] dark:bg-slate-800">
                          {sk.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                    <span className="text-slate-500">
                      Notified: <strong>{c.notified_count}</strong> · Responded: <strong>{c.responded_count}</strong>
                    </span>
                    {user?.role === "volunteer" && (
                      <MotionButton
                        disabled={c.user_responded}
                        onClick={() => handleRespondCallout(c.id)}
                        className={`rounded-xl px-4 py-1.5 text-xs font-semibold ${
                          c.user_responded
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : "bg-rose-700 text-white hover:bg-rose-800"
                        }`}
                      >
                        {c.user_responded ? "Response Recorded ✓" : "I Can Respond"}
                      </MotionButton>
                    )}
                  </div>
                </AnimatedCard>
              ))
            )}
          </div>

          {isAdmin && (
            <form
              onSubmit={handleCreateEmergency}
              className="h-fit space-y-3 rounded-2xl border border-rose-200 bg-white p-5 dark:border-rose-900/60 dark:bg-slate-900"
            >
              <h2 className="font-bold text-sm text-rose-700 dark:text-rose-400">Broadcast Emergency Call-Out</h2>
              <input
                required
                value={emTitle}
                onChange={(e) => setEmTitle(e.target.value)}
                placeholder="Urgent dispatch title"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <textarea
                required
                rows={3}
                value={emMessage}
                onChange={(e) => setEmMessage(e.target.value)}
                placeholder="Clear action, location, and contact instructions..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={emUrgency}
                  onChange={(e) => setEmUrgency(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={emRadius}
                  onChange={(e) => setEmRadius(Number(e.target.value))}
                  placeholder="Radius km"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <input
                value={emCity}
                onChange={(e) => setEmCity(e.target.value)}
                placeholder="City / Pincode (e.g. New Delhi)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={emSkills}
                onChange={(e) => setEmSkills(e.target.value)}
                placeholder="Required skills comma-separated"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <MotionButton
                type="submit"
                className="w-full rounded-xl bg-rose-700 py-2.5 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Send Nearby Emergency Alert
              </MotionButton>
            </form>
          )}
        </div>
      )}

      {tab === "bulk" && isAdmin && (
        <form
          onSubmit={handleBulkSend}
          className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="font-bold text-base">Bulk Multi-Channel Messaging (Admin)</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={bulkRole}
              onChange={(e) => setBulkRole(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Any Role</option>
              <option value="volunteer">Volunteers</option>
              <option value="coordinator">Coordinators</option>
            </select>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Any Status</option>
              <option value="approved">Approved Only</option>
              <option value="pending">Pending Review</option>
            </select>
            <input
              value={bulkCity}
              onChange={(e) => setBulkCity(e.target.value)}
              placeholder="Filter City (optional)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              value={bulkSkill}
              onChange={(e) => setBulkSkill(e.target.value)}
              placeholder="Filter Skill (optional)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            {(["in_app", "email", "sms"] as const).map((ch) => (
              <label key={ch} className="inline-flex items-center gap-2 uppercase font-semibold">
                <input type="checkbox" checked={bulkChannels.includes(ch)} onChange={() => toggleBulkChannel(ch)} />
                {ch.replace("_", "-")}
              </label>
            ))}
          </div>

          <input
            required
            value={bulkSubject}
            onChange={(e) => setBulkSubject(e.target.value)}
            placeholder="Message subject"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            required
            rows={4}
            value={bulkBody}
            onChange={(e) => setBulkBody(e.target.value)}
            placeholder="Write message content..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />

          <MotionButton
            type="submit"
            disabled={bulkChannels.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" /> Dispatch Bulk Message
          </MotionButton>
        </form>
      )}
    </div>
  );
}
