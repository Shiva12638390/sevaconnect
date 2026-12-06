import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Download, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDateTime, formatIndianTime } from "../../lib/formatters";
import { EventItem } from "../../types";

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

export function AttendancePage() {
  const { user, refreshUser } = useAuth();
  const { t } = useTranslation();
  const isStaff = user?.role === "admin" || user?.role === "coordinator";

  const [items, setItems] = useState<AttendanceItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Volunteer manual hours form
  const [evId, setEvId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [notes, setNotes] = useState("");

  const load = async () => {
    try {
      if (isStaff) {
        const params = statusFilter ? `?approval_status=${statusFilter}` : "";
        const res = await apiFetch<{ items: AttendanceItem[] }>(`/attendance${params}`);
        setItems(res.items);
      } else {
        const [attRes, evRes] = await Promise.all([
          apiFetch<{ items: AttendanceItem[] }>("/attendance/me"),
          apiFetch<{ items: EventItem[] }>("/events")
        ]);
        setItems(attRes.items);
        setEvents(evRes.items);
        if (!evId && evRes.items.length > 0) setEvId(evRes.items[0].id);
      }
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Unable to load attendance.");
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, user?.role]);

  const handleReview = async (attId: string, approval_status: "approved" | "adjusted" | "rejected", defaultHours: number) => {
    setErr("");
    setMsg("");
    let adjusted_hours: number | undefined;
    if (approval_status === "adjusted") {
      const val = window.prompt("Enter adjusted verified hours:", String(defaultHours));
      if (!val) return;
      adjusted_hours = Number(val);
    }
    try {
      await apiFetch(`/attendance/${attId}/approve`, {
        method: "PATCH",
        body: JSON.stringify({ approval_status, adjusted_hours })
      });
      setMsg(`Attendance marked as ${approval_status}.`);
      load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to update attendance.");
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiFetch("/attendance/manual", {
        method: "POST",
        body: JSON.stringify({
          event_id: evId,
          check_in_at: new Date(checkIn).toISOString(),
          check_out_at: new Date(checkOut).toISOString(),
          notes
        })
      });
      setMsg("Manual attendance request submitted for approval.");
      setNotes("");
      await refreshUser();
      load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Submission failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{isStaff ? t("pages.attendanceStaffTitle") : t("pages.attendanceVolunteerTitle")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isStaff
              ? "Review QR check-ins and manual hour submissions. Approved hours count toward volunteer records."
              : `Total Verified Hours: ${user?.total_verified_hours ?? 0} hrs`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isStaff && (
            <button
              onClick={() => downloadAuthenticatedFile("/reports/volunteers/me/hours.pdf", "my-service-hours.pdf")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" /> Hours Record PDF
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
          {isStaff && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="adjusted">Adjusted</option>
              <option value="rejected">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {err}
        </div>
      )}

      {!isStaff && (
        <form onSubmit={handleManualSubmit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Clock className="h-4 w-4 text-teal-600" />
            Submit Manual Hours Request
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <select value={evId} onChange={(e) => setEvId(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950">
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
            <input type="datetime-local" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <input type="datetime-local" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (e.g. Coordinator confirmed field hours)" className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
            <button type="submit" className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white">Submit</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950">
            <tr>
              {isStaff && <th className="p-3">Volunteer</th>}
              <th className="p-3">Event</th>
              <th className="p-3">Method &amp; Time</th>
              <th className="p-3">Hours</th>
              <th className="p-3">Approval</th>
              {isStaff && <th className="p-3">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((att) => (
              <tr key={att.id}>
                {isStaff && (
                  <td className="p-3">
                    <div className="font-semibold">{att.volunteer?.full_name || att.volunteer_id}</div>
                    <div className="text-slate-500">{att.volunteer?.email}</div>
                  </td>
                )}
                <td className="p-3">
                  <div className="font-medium">{att.event?.title || att.event_id}</div>
                  <div className="text-slate-500">{att.notes}</div>
                </td>
                <td className="p-3">
                  <div className="uppercase text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                    {att.method.replace(/_/g, " ")}
                  </div>
                  <div className="text-slate-500">
                    {formatIndianDateTime(att.check_in_at)}
                    {att.check_out_at ? ` → ${formatIndianTime(att.check_out_at)}` : " (Active)"}
                  </div>
                </td>
                <td className="p-3 font-bold">{att.duration_hours} hrs</td>
                <td className="p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={att.approval_status} />
                    {!isStaff && (att.approval_status === "approved" || att.approval_status === "adjusted") && (
                      <button
                        onClick={() =>
                          downloadAuthenticatedFile(
                            `/reports/volunteers/me/certificate/${att.event_id}.pdf`,
                            `certificate-${att.event_id}.pdf`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-700 px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300"
                      >
                        <Download className="h-3 w-3" /> Certificate PDF
                      </button>
                    )}
                  </div>
                </td>
                {isStaff && (
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => handleReview(att.id, "approved", att.duration_hours)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleReview(att.id, "adjusted", att.duration_hours)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
                      >
                        Adjust
                      </button>
                      <button
                        onClick={() => handleReview(att.id, "rejected", att.duration_hours)}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
