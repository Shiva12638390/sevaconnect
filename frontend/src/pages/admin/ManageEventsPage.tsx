import React, { useEffect, useState } from "react";
import { ClipboardCheck, Plus, QrCode, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch, ApiError } from "../../api/client";
import { LocationPickerMap } from "../../components/map/LocationPickerMap";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { ChipInput } from "../../components/ui/ChipInput";
import { CityPincodeFields } from "../../components/ui/CityPincodeFields";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { useAuth } from "../../contexts/AuthContext";
import {
  parseAndValidateTagList,
  SUGGESTED_SKILLS,
  VALIDATION_LIMITS,
  validateAddress,
  validateCity,
  validateEventForm,
  validatePincode,
  validateShiftForm
} from "../../lib/validation";
import { ApplicationItem, EventItem, ShiftItem, SuggestedVolunteer, User } from "../../types";

const SKILL_SUGGESTIONS = SUGGESTED_SKILLS.map((s) => ({
  value: s,
  label: s.replace(/_/g, " ")
}));

export function ManageEventsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedVolunteer[]>([]);
  const [coordinators, setCoordinators] = useState<User[]>([]);
  const [createCoordIds, setCreateCoordIds] = useState<string[]>([]);
  const [editCoordIds, setEditCoordIds] = useState<string[]>([]);
  const [savingCoords, setSavingCoords] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  // Create Event Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [cause, setCause] = useState("Education");
  const [city, setCity] = useState("New Delhi");
  const [pincode, setPincode] = useState("110001");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState(28.6139);
  const [lng, setLng] = useState(77.209);
  const [needed, setNeeded] = useState(10);
  const [skills, setSkills] = useState<string[]>(["teaching", "counseling"]);
  const [startAt, setStartAt] = useState(() => new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 16));
  const [endAt, setEndAt] = useState(() => new Date(Date.now() + 86400000 * 3 + 14400000).toISOString().slice(0, 16));
  const [eventErrors, setEventErrors] = useState<Record<string, string>>({});

  // Create Shift Form
  const [shiftTitle, setShiftTitle] = useState("");
  const [shiftCap, setShiftCap] = useState(5);
  const [shiftStart, setShiftStart] = useState("");
  const [shiftEnd, setShiftEnd] = useState("");
  const [shiftErrors, setShiftErrors] = useState<Record<string, string>>({});

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadEvents = async () => {
    const query = isAdmin ? "/events" : "/events?assigned_only=true";
    const res = await apiFetch<{ items: EventItem[] }>(query);
    setEvents(res.items);
    if (!selectedId && res.items.length > 0) {
      setSelectedId(res.items[0].id);
    }
  };

  const loadCoordinators = async () => {
    if (!isAdmin) return;
    try {
      const res = await apiFetch<{ items: User[] }>("/volunteers?role=coordinator&status=approved");
      setCoordinators(res.items);
    } catch {
      // Ignore if non-admin or unavailable
    }
  };

  const toggleCoordId = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const renderCoordinatorPicker = (
    selectedIds: string[],
    onToggle: (coordinatorId: string) => void
  ) =>
    coordinators.length === 0 ? (
      <p className="text-xs text-slate-500">
        No approved coordinators yet. Add one under Volunteers -&gt; Add Coordinator (Google Sign-In).
      </p>
    ) : (
      <div className="flex flex-wrap gap-2">
        {coordinators.map((c) => {
          const active = selectedIds.includes(c.id);
          return (
            <label
              key={c.id}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                active
                  ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={() => onToggle(c.id)}
                className="accent-teal-600"
              />
              <span>{c.full_name} ({c.email})</span>
            </label>
          );
        })}
      </div>
    );

  const loadEventDetails = async (evId: string) => {
    if (!evId) return;
    try {
      const [appRes, shRes, sugRes] = await Promise.all([
        apiFetch<{ items: ApplicationItem[] }>(`/events/${evId}/applications`),
        apiFetch<{ items: ShiftItem[] }>(`/events/${evId}/shifts`),
        apiFetch<{ items: SuggestedVolunteer[] }>(`/events/${evId}/suggested-volunteers`)
      ]);
      setApps(appRes.items);
      setShifts(shRes.items);
      setSuggestions(sugRes.items);

      const ev = events.find((e) => e.id === evId);
      if (ev) {
        setShiftStart(new Date(ev.start_at).toISOString().slice(0, 16));
        setShiftEnd(new Date(ev.end_at).toISOString().slice(0, 16));
      }
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Could not load event workspace.");
    }
  };

  useEffect(() => {
    loadEvents();
    loadCoordinators();
  }, []);

  useEffect(() => {
    if (selectedId) loadEventDetails(selectedId);
  }, [selectedId]);

  useEffect(() => {
    const current = events.find((e) => e.id === selectedId);
    setEditCoordIds(current?.coordinator_ids || []);
  }, [selectedId, events]);

  const setEventFieldErr = (key: string, msgText: string | null) => {
    setEventErrors((prev) => {
      if (!msgText) {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: msgText };
    });
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const check = validateEventForm({
      title,
      description,
      cause,
      address,
      city,
      pincode,
      startAt,
      endAt,
      volunteersNeeded: Number(needed),
      requiredSkills: skills
    });
    setEventErrors(check.errors);
    if (!check.valid) {
      setErr(check.firstError);
      return;
    }
    try {
      const created = await apiFetch<EventItem & { nearby_alerts_sent?: number }>("/events", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          cause: cause.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          address: address.trim(),
          lat,
          lng,
          volunteers_needed: Number(needed),
          required_skills: skills,
          coordinator_ids: createCoordIds,
          start_at: new Date(startAt).toISOString(),
          end_at: new Date(endAt).toISOString()
        })
      });
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setCreateCoordIds([]);
      setEventErrors({});
      setMsg(`Event created! Sent nearby alerts to ${created.nearby_alerts_sent ?? 0} volunteer(s).`);
      await loadEvents();
      setSelectedId(created.id);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Event creation failed.");
    }
  };

  const handleReviewApp = async (appId: string, status: "approved" | "rejected") => {
    setErr("");
    try {
      await apiFetch(`/applications/${appId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadEvents();
      await loadEventDetails(selectedId);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to review application.");
    }
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setErr("");
    const check = validateShiftForm({
      title: shiftTitle,
      startAt: shiftStart,
      endAt: shiftEnd,
      capacity: Number(shiftCap)
    });
    setShiftErrors(check.errors);
    if (!check.valid) {
      setErr(check.firstError);
      return;
    }
    try {
      await apiFetch(`/events/${selectedId}/shifts`, {
        method: "POST",
        body: JSON.stringify({
          title: shiftTitle.trim(),
          capacity: Number(shiftCap),
          start_at: new Date(shiftStart).toISOString(),
          end_at: new Date(shiftEnd).toISOString()
        })
      });
      setShiftTitle("");
      setShiftErrors({});
      loadEventDetails(selectedId);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to create shift.");
    }
  };

  const handleSaveCoordinators = async () => {
    if (!selectedId || !isAdmin) return;
    setErr("");
    setMsg("");
    setSavingCoords(true);
    try {
      await apiFetch(`/events/${selectedId}`, {
        method: "PUT",
        body: JSON.stringify({ coordinator_ids: editCoordIds })
      });
      setMsg("Assigned coordinators updated.");
      await loadEvents();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to update coordinators.");
    } finally {
      setSavingCoords(false);
    }
  };

  const selectedEvent = events.find((e) => e.id === selectedId);

  return (
    <PageTransition>
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Events, Applications & Matching</h1>
          <p className="text-xs text-slate-500">
            Manage shifts, review volunteer applications atomically, and inspect auto-suggested volunteer matches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/attendance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ClipboardCheck className="h-4 w-4 text-teal-600" /> Take Attendance
          </Link>
          <Link
            to="/scanner"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <QrCode className="h-4 w-4 text-teal-600" /> QR Scanner
          </Link>
          {isAdmin && (
            <button
              onClick={() => setShowCreate((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" /> Create Event
            </button>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">{err}</div>}

      {showCreate && isAdmin && (
        <form onSubmit={handleCreateEvent} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold">New NGO Opportunity (Click Map to Drop Pin)</h2>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <FieldLabelWithCounter
                htmlFor="ev-title"
                label="Event Title"
                requiredMark
                current={title.trim().length}
                max={VALIDATION_LIMITS.eventTitleMax}
              />
              <Input
                id="ev-title"
                required
                maxLength={VALIDATION_LIMITS.eventTitleMax}
                error={Boolean(eventErrors.title)}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (eventErrors.title) {
                    setEventFieldErr(
                      "title",
                      validateEventForm({
                        title: e.target.value,
                        description,
                        cause,
                        address,
                        city,
                        pincode,
                        startAt,
                        endAt,
                        volunteersNeeded: Number(needed)
                      }).errors.title || null
                    );
                  }
                }}
                onBlur={() =>
                  setEventFieldErr(
                    "title",
                    validateEventForm({
                      title,
                      description,
                      cause,
                      address,
                      city,
                      pincode,
                      startAt,
                      endAt,
                      volunteersNeeded: Number(needed)
                    }).errors.title || null
                  )
                }
                placeholder="Event Title"
              />
              {eventErrors.title && (
                <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.title}</p>
              )}
            </div>

            <div className="min-w-0">
              <FieldLabelWithCounter
                htmlFor="ev-cause"
                label="Cause"
                requiredMark
                current={cause.trim().length}
                max={VALIDATION_LIMITS.causeMax}
              />
              <Input
                id="ev-cause"
                required
                maxLength={VALIDATION_LIMITS.causeMax}
                error={Boolean(eventErrors.cause)}
                value={cause}
                onChange={(e) => setCause(e.target.value)}
                onBlur={() =>
                  setEventFieldErr(
                    "cause",
                    validateEventForm({
                      title,
                      description,
                      cause,
                      address,
                      city,
                      pincode,
                      startAt,
                      endAt,
                      volunteersNeeded: Number(needed)
                    }).errors.cause || null
                  )
                }
                placeholder="Cause (e.g. Education)"
              />
              {eventErrors.cause && (
                <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.cause}</p>
              )}
            </div>

            <div className="min-w-0">
              <FieldLabelWithCounter
                htmlFor="ev-address"
                label="Venue Address"
                requiredMark
                current={address.trim().length}
                max={VALIDATION_LIMITS.addressMax}
              />
              <Input
                id="ev-address"
                required
                maxLength={VALIDATION_LIMITS.addressMax}
                error={Boolean(eventErrors.address)}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (eventErrors.address) setEventFieldErr("address", validateAddress(e.target.value, { required: true }));
                }}
                onBlur={() => setEventFieldErr("address", validateAddress(address, { required: true }))}
                placeholder="Venue Address"
              />
              {eventErrors.address && (
                <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.address}</p>
              )}
            </div>

            <div className="min-w-0">
              <CityPincodeFields
                cityId="ev-city"
                pincodeId="ev-pincode"
                city={city}
                pincode={pincode}
                requiredCity
                cityError={eventErrors.city}
                pincodeError={eventErrors.pincode}
                onCityChange={(v) => {
                  setCity(v);
                  if (eventErrors.city) setEventFieldErr("city", validateCity(v, { required: true }));
                }}
                onPincodeChange={(v) => {
                  setPincode(v);
                  if (eventErrors.pincode) setEventFieldErr("pincode", validatePincode(v));
                }}
                onCityBlur={() => setEventFieldErr("city", validateCity(city, { required: true }))}
                onPincodeBlur={() => setEventFieldErr("pincode", validatePincode(pincode))}
                onCoordsResolved={(la, ln) => {
                  setLat(la);
                  setLng(ln);
                }}
              />
            </div>

            <div className="min-w-0">
              <Label htmlFor="ev-start" requiredMark>Start Date &amp; Time</Label>
              <Input
                id="ev-start"
                type="datetime-local"
                required
                className="font-mono text-xs"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                onBlur={() =>
                  setEventFieldErr(
                    "schedule",
                    validateEventForm({
                      title,
                      description,
                      cause,
                      address,
                      city,
                      pincode,
                      startAt,
                      endAt,
                      volunteersNeeded: Number(needed)
                    }).errors.schedule || null
                  )
                }
              />
            </div>

            <div className="min-w-0">
              <Label htmlFor="ev-end" requiredMark>End Date &amp; Time</Label>
              <Input
                id="ev-end"
                type="datetime-local"
                required
                className="font-mono text-xs"
                value={endAt}
                error={Boolean(eventErrors.schedule)}
                onChange={(e) => setEndAt(e.target.value)}
                onBlur={() =>
                  setEventFieldErr(
                    "schedule",
                    validateEventForm({
                      title,
                      description,
                      cause,
                      address,
                      city,
                      pincode,
                      startAt,
                      endAt,
                      volunteersNeeded: Number(needed)
                    }).errors.schedule || null
                  )
                }
              />
              {eventErrors.schedule && (
                <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.schedule}</p>
              )}
            </div>

            <div className="min-w-0">
              <Label htmlFor="ev-needed" requiredMark>Volunteers Needed</Label>
              <Input
                id="ev-needed"
                type="number"
                min={1}
                max={5000}
                required
                error={Boolean(eventErrors.volunteersNeeded)}
                value={needed}
                onChange={(e) => setNeeded(Number(e.target.value))}
                placeholder="Volunteers Needed"
              />
              {eventErrors.volunteersNeeded && (
                <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.volunteersNeeded}</p>
              )}
            </div>

            <div className="min-w-0 sm:col-span-2">
              <ChipInput
                id="ev-skills"
                label="Required Skills"
                values={skills}
                onChange={(next) => {
                  setSkills(next);
                  const res = parseAndValidateTagList(
                    next,
                    "skills",
                    VALIDATION_LIMITS.maxSkills,
                    VALIDATION_LIMITS.maxSkillLen
                  );
                  setEventFieldErr("skills", res.error);
                }}
                suggestions={SKILL_SUGGESTIONS}
                maxItems={VALIDATION_LIMITS.maxSkills}
                maxItemLength={VALIDATION_LIMITS.maxSkillLen}
                allowCustom
                error={eventErrors.skills}
                onError={(m) => setEventFieldErr("skills", m)}
              />
            </div>
          </div>

          <div className="min-w-0">
            <FieldLabelWithCounter
              htmlFor="ev-desc"
              label="Event Description"
              requiredMark
              current={description.trim().length}
              max={VALIDATION_LIMITS.eventDescMax}
            />
            <Textarea
              id="ev-desc"
              required
              rows={3}
              maxLength={VALIDATION_LIMITS.eventDescMax}
              error={Boolean(eventErrors.description)}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() =>
                setEventFieldErr(
                  "description",
                  validateEventForm({
                    title,
                    description,
                    cause,
                    address,
                    city,
                    pincode,
                    startAt,
                    endAt,
                    volunteersNeeded: Number(needed)
                  }).errors.description || null
                )
              }
              placeholder="Event description..."
            />
            {eventErrors.description && (
              <p className="mt-1 text-[11px] font-medium text-destructive">{eventErrors.description}</p>
            )}
          </div>
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Assign Coordinators (Optional)
            </div>
            {renderCoordinatorPicker(createCoordIds, (cid) =>
              setCreateCoordIds((prev) => toggleCoordId(prev, cid))
            )}
          </div>
          <div className="text-xs text-slate-500">Pin Coordinates: {lat}, {lng}</div>
          <LocationPickerMap lat={lat} lng={lng} onChange={(la, ln) => { setLat(la); setLng(ln); }} />
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white">
              Publish Event & Notify Nearby Volunteers
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {events.map((ev) => (
          <button
            key={ev.id}
            onClick={() => setSelectedId(ev.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              selectedId === ev.id
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
            }`}
          >
            {ev.title} ({ev.approved_count}/{ev.volunteers_needed})
          </button>
        ))}
      </div>

      {selectedEvent && (
        <div className="space-y-6">
          {isAdmin && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold">Assigned Coordinators for {selectedEvent.title}</h2>
                  <p className="text-xs text-slate-500">
                    Assigned coordinators can manage shifts, attendance, and applications for this event.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingCoords}
                  onClick={handleSaveCoordinators}
                  className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingCoords ? "Saving..." : "Save Coordinators"}
                </button>
              </div>
              <div className="mt-3">
                {renderCoordinatorPicker(editCoordIds, (cid) =>
                  setEditCoordIds((prev) => toggleCoordId(prev, cid))
                )}
              </div>
            </section>
          )}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Applications Review */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Applications ({selectedEvent.approved_count}/{selectedEvent.volunteers_needed})</h2>
              <StatusBadge value={selectedEvent.status} />
            </div>
            {apps.length === 0 ? (
              <p className="text-xs text-slate-500">No applications yet.</p>
            ) : (
              <div className="space-y-2.5">
                {apps.map((app) => (
                  <div key={app.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                    <div>
                      <div className="font-semibold">{app.volunteer?.full_name || app.volunteer_id}</div>
                      <div className="text-slate-500">{app.volunteer?.city} • {app.volunteer?.skills.join(", ")}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge value={app.status} />
                      {app.status === "pending" && (
                        <>
                          <button onClick={() => handleReviewApp(app.id, "approved")} className="rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800">Approve</button>
                          <button onClick={() => handleReviewApp(app.id, "rejected")} className="rounded-lg bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800">Reject</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Shift Manager */}
            <h3 className="mt-6 mb-2 text-sm font-bold">Event Shifts ({shifts.length})</h3>
            <div className="space-y-2">
              {shifts.map((sh) => (
                <div key={sh.id} className="flex justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                  <span>{sh.title}</span>
                  <span className="font-medium">{sh.assigned_count}/{sh.capacity}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateShift} noValidate className="mt-3 space-y-2">
              <div className="grid gap-2 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <Input
                    required
                    maxLength={VALIDATION_LIMITS.shiftTitleMax}
                    value={shiftTitle}
                    error={Boolean(shiftErrors.title)}
                    onChange={(e) => {
                      setShiftTitle(e.target.value);
                      if (shiftErrors.title) setShiftErrors((p) => ({ ...p, title: "" }));
                    }}
                    onBlur={() =>
                      setShiftErrors((p) => ({
                        ...p,
                        title:
                          validateShiftForm({
                            title: shiftTitle,
                            startAt: shiftStart,
                            endAt: shiftEnd,
                            capacity: Number(shiftCap)
                          }).errors.title || ""
                      }))
                    }
                    placeholder="New Shift Title"
                    className="h-9 text-xs"
                  />
                </div>
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={shiftCap}
                  onChange={(e) => setShiftCap(Number(e.target.value))}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" className="h-9">
                  Add Shift
                </Button>
              </div>
              {shiftErrors.title && <p className="text-[11px] font-medium text-destructive">{shiftErrors.title}</p>}
            </form>
          </section>

          {/* Auto-Suggested Volunteer Matching */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
              <Sparkles className="h-4 w-4 text-teal-600" />
              Auto-Suggested Volunteers
            </h2>
            <div className="space-y-2.5">
              {suggestions.map((s) => (
                <div key={s.volunteer_id} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">{s.full_name}</div>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                      {s.match_score}% match
                    </span>
                  </div>
                  <div className="mt-1 text-slate-500">
                    {s.city} • {s.distance_km !== null ? `${s.distance_km} km away` : "Distance N/A"} •{" "}
                    {s.availability_match ? "Availability matches" : "Check availability"}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {s.matched_skills.map((mk) => (
                      <span key={mk} className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        ✓ {mk}
                      </span>
                    ))}
                    {s.application_status && <StatusBadge value={s.application_status} />}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        </div>
      )}
    </div>
    </PageTransition>
  );
}
