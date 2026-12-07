import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { PageHeader } from "../../components/shared/PageHeader";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { EventItem } from "../../types";

const PERIOD_OPTIONS = [
  { value: "monthly", label: "Monthly Impact Report" },
  { value: "annual", label: "Annual Donor Report" }
];

export function ReportsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const isAdmin = user?.role === "admin";
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setLoadingEvents(true);
    const query = isAdmin ? "/events" : "/events?assigned_only=true";
    apiFetch<{ items: EventItem[] }>(query)
      .then((res) => {
        setEvents(res.items);
        if (res.items.length > 0) setSelectedEventId(res.items[0].id);
      })
      .catch((error) => {
        setErr(error instanceof ApiError ? error.message : "Failed to load events for reports.");
      })
      .finally(() => {
        setLoadingEvents(false);
      });
  }, [isAdmin]);

  const eventOptions = useMemo(
    () => events.map((ev) => ({ value: ev.id, label: `${ev.title} (${ev.status})` })),
    [events]
  );

  const runDownload = async (key: string, path: string, filename: string, options?: RequestInit) => {
    setErr("");
    setMsg("");
    setDownloadingKey(key);
    try {
      await downloadAuthenticatedFile(path, filename, options);
      setMsg(`Downloaded ${filename}`);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Download failed.");
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Exports & Compliance"
          title={t("pages.reportsTitle")}
          subtitle={t("pages.reportsSubtitle")}
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="no-print"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" /> {t("common.print")}
            </Button>
          }
        />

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

        {loadingEvents ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
        ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Event-Specific PDFs & Exports */}
          <AnimatedCard>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Event Attendance Sheets &amp; Bulk Certificates
              </CardTitle>
              <CardDescription>
                Generate printable sign-in sheets with embedded QR verification or download participant certificates.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="report-event">Select Event</Label>
                <Select
                  value={selectedEventId}
                  items={eventOptions}
                  onValueChange={(value) => {
                    if (value !== null) setSelectedEventId(value);
                  }}
                >
                  <SelectTrigger id="report-event" aria-label="Select event for report" disabled={events.length === 0}>
                    <SelectValue placeholder={events.length === 0 ? "No events available" : "Select an event"} />
                  </SelectTrigger>
                  <SelectContent>
                    {events.map((ev) => (
                      <SelectItem key={ev.id} value={ev.id}>
                        {ev.title} ({ev.status})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedEventId}
                  loading={downloadingKey === "att-sheet"}
                  onClick={() =>
                    runDownload(
                      "att-sheet",
                      `/reports/events/${selectedEventId}/attendance-sheet.pdf`,
                      `attendance-sheet-${selectedEventId}.pdf`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" /> Printable Attendance Sheet (PDF + QR)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selectedEventId}
                  loading={downloadingKey === "cert-zip"}
                  className="border-teal-600 text-teal-700 hover:bg-teal-50 dark:text-teal-300"
                  onClick={() =>
                    runDownload(
                      "cert-zip",
                      `/reports/admin/bulk-certificates.zip?event_id=${selectedEventId}`,
                      `certificates-${selectedEventId}.zip`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" /> Bulk Certificates (ZIP)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selectedEventId}
                  loading={downloadingKey === "cert-pdf"}
                  onClick={() =>
                    runDownload(
                      "cert-pdf",
                      `/reports/admin/bulk-certificates.zip?event_id=${selectedEventId}&format=pdf`,
                      `bulk-certificates-${selectedEventId}.pdf`
                    )
                  }
                >
                  Bulk Certificates (Merged PDF)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selectedEventId}
                  loading={downloadingKey === "att-xlsx"}
                  onClick={() =>
                    runDownload(
                      "att-xlsx",
                      `/reports/exports/attendance.xlsx?event_id=${selectedEventId}`,
                      `attendance-${selectedEventId}.xlsx`
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Attendance Excel (.xlsx)
                </Button>
              </div>
            </CardContent>
          </Card>
          </AnimatedCard>

          {/* Admin Global Reports & Donor Impact */}
          {isAdmin && (
            <AnimatedCard delay={0.05}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="text-base">NGO Impact, Donor &amp; Directory Reports</CardTitle>
                <CardDescription>
                  Export organization-wide summary reports, bulk ID cards, and structured CSV/XLSX datasets.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Label htmlFor="impact-period">Impact Period:</Label>
                  <div className="w-56">
                    <Select
                      value={period}
                      items={PERIOD_OPTIONS}
                      onValueChange={(value) => {
                        if (value === "monthly" || value === "annual") setPeriod(value);
                      }}
                    >
                      <SelectTrigger id="impact-period" aria-label="Select impact period">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PERIOD_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    loading={downloadingKey === "impact-pdf"}
                    onClick={() =>
                      runDownload(
                        "impact-pdf",
                        `/reports/admin/impact.pdf?period=${period}`,
                        `${period}-impact-report.pdf`
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" /> Impact &amp; Donor PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={downloadingKey === "vol-pdf"}
                    onClick={() => runDownload("vol-pdf", "/reports/admin/volunteers.pdf", "volunteers-directory.pdf")}
                  >
                    Volunteers List PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={downloadingKey === "hours-pdf"}
                    onClick={() => runDownload("hours-pdf", "/reports/admin/hours.pdf", "hours-attendance-report.pdf")}
                  >
                    Hours &amp; Attendance PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={downloadingKey === "id-cards"}
                    className="border-teal-600 text-teal-700 hover:bg-teal-50 dark:text-teal-300"
                    onClick={() =>
                      runDownload("id-cards", "/reports/admin/bulk-id-cards.pdf", "bulk-volunteer-id-cards.pdf", {
                        method: "POST",
                        body: JSON.stringify({})
                      })
                    }
                  >
                    Bulk ID Cards PDF
                  </Button>
                </div>

                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    CSV &amp; Excel (.xlsx) Data Exports
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(["volunteers", "events", "attendance", "impact"] as const).map((ds) => (
                      <React.Fragment key={ds}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          loading={downloadingKey === `${ds}-csv`}
                          className="capitalize"
                          onClick={() => runDownload(`${ds}-csv`, `/reports/exports/${ds}.csv`, `${ds}.csv`)}
                        >
                          {ds}.csv
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          loading={downloadingKey === `${ds}-xlsx`}
                          className="capitalize"
                          onClick={() => runDownload(`${ds}-xlsx`, `/reports/exports/${ds}.xlsx`, `${ds}.xlsx`)}
                        >
                          {ds}.xlsx
                        </Button>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
            </AnimatedCard>
          )}
        </div>
        )}
      </div>
    </PageTransition>
  );
}
