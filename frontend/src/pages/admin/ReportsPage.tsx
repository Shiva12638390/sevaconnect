import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { EventItem } from "../../types";

export function ReportsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const isAdmin = user?.role === "admin";
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const query = isAdmin ? "/events" : "/events?assigned_only=true";
    apiFetch<{ items: EventItem[] }>(query).then((res) => {
      setEvents(res.items);
      if (res.items.length > 0) setSelectedEventId(res.items[0].id);
    });
  }, [isAdmin]);

  const runDownload = async (path: string, filename: string, options?: RequestInit) => {
    setErr("");
    setMsg("");
    try {
      await downloadAuthenticatedFile(path, filename, options);
      setMsg(`Downloaded ${filename}`);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Download failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("pages.reportsTitle")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("pages.reportsSubtitle")}
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Printer className="h-4 w-4" /> {t("common.print")}
        </button>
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

      <div className="grid gap-6 md:grid-cols-2">
        {/* Event-Specific PDFs & Exports */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <FileText className="h-4 w-4 text-teal-600" />
            Event Attendance Sheets &amp; Bulk Certificates
          </h2>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.status})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-2">
            <button
              disabled={!selectedEventId}
              onClick={() =>
                runDownload(`/reports/events/${selectedEventId}/attendance-sheet.pdf`, `attendance-sheet-${selectedEventId}.pdf`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Download className="h-3.5 w-3.5" /> Printable Attendance Sheet (PDF + QR)
            </button>
            <button
              disabled={!selectedEventId}
              onClick={() =>
                runDownload(`/reports/admin/bulk-certificates.zip?event_id=${selectedEventId}`, `certificates-${selectedEventId}.zip`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300"
            >
              <Download className="h-3.5 w-3.5" /> Bulk Certificates (ZIP)
            </button>
            <button
              disabled={!selectedEventId}
              onClick={() =>
                runDownload(`/reports/admin/bulk-certificates.zip?event_id=${selectedEventId}&format=pdf`, `bulk-certificates-${selectedEventId}.pdf`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
            >
              Bulk Certificates (Merged PDF)
            </button>
            <button
              disabled={!selectedEventId}
              onClick={() =>
                runDownload(`/reports/exports/attendance.xlsx?event_id=${selectedEventId}`, `attendance-${selectedEventId}.xlsx`)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Attendance Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Admin Global Reports & Donor Impact */}
        {isAdmin && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">NGO Impact, Donor &amp; Directory Reports</h2>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium">Impact Period:</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as "monthly" | "annual")}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="monthly">Monthly Impact Report</option>
                <option value="annual">Annual Donor Report</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => runDownload(`/reports/admin/impact.pdf?period=${period}`, `${period}-impact-report.pdf`)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" /> Impact &amp; Donor PDF
              </button>
              <button
                onClick={() => runDownload("/reports/admin/volunteers.pdf", "volunteers-directory.pdf")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
              >
                Volunteers List PDF
              </button>
              <button
                onClick={() => runDownload("/reports/admin/hours.pdf", "hours-attendance-report.pdf")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
              >
                Hours &amp; Attendance PDF
              </button>
              <button
                onClick={() =>
                  runDownload("/reports/admin/bulk-id-cards.pdf", "bulk-volunteer-id-cards.pdf", {
                    method: "POST",
                    body: JSON.stringify({})
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300"
              >
                Bulk ID Cards PDF
              </button>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 text-xs font-semibold text-slate-500">CSV &amp; Excel (.xlsx) Data Exports</div>
              <div className="flex flex-wrap gap-2 text-xs">
                {(["volunteers", "events", "attendance", "impact"] as const).map((ds) => (
                  <React.Fragment key={ds}>
                    <button
                      onClick={() => runDownload(`/reports/exports/${ds}.csv`, `${ds}.csv`)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 font-medium capitalize hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {ds}.csv
                    </button>
                    <button
                      onClick={() => runDownload(`/reports/exports/${ds}.xlsx`, `${ds}.xlsx`)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 font-medium capitalize hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {ds}.xlsx
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
