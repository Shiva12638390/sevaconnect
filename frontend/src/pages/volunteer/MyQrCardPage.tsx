import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, RefreshCw, ShieldCheck, WifiOff } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { AnimatedCard, MotionButton, PageTransition } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDate } from "../../lib/formatters";
import { clearOfflineQr, getOfflineQr, OfflineQrRecord, saveOfflineQr } from "../../lib/offlineDb";

interface QrIdResponse {
  token: string;
  qr_data_uri: string;
  qr_version: number;
  grace_until?: string | null;
  expires_at: string;
  volunteer: OfflineQrRecord["volunteer"];
}

export function MyQrCardPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [qrData, setQrData] = useState<QrIdResponse | null>(null);
  const [loadingQr, setLoadingQr] = useState(true);
  const [offlineCached, setOfflineCached] = useState(false);
  const [cachedAt, setCachedAt] = useState<string>("");
  const [checkInMsg, setCheckInMsg] = useState("");
  const [err, setErr] = useState("");

  const loadQr = async () => {
    setLoadingQr(true);
    setErr("");
    try {
      const res = await apiFetch<QrIdResponse>("/qr/my-id-token");
      setQrData(res);
      setOfflineCached(false);
      setCachedAt(new Date().toISOString());
      await saveOfflineQr({
        userId: res.volunteer.id,
        token: res.token,
        qrDataUri: res.qr_data_uri,
        qrVersion: res.qr_version,
        expiresAt: res.expires_at,
        graceUntil: res.grace_until,
        volunteer: res.volunteer
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        await clearOfflineQr();
        setQrData(null);
        setErr(error.message);
        return;
      }
      const cached = await getOfflineQr();
      if (cached && (!user || cached.userId === user.id)) {
        setQrData({
          token: cached.token,
          qr_data_uri: cached.qrDataUri,
          qr_version: cached.qrVersion,
          grace_until: cached.graceUntil,
          expires_at: cached.expiresAt,
          volunteer: cached.volunteer
        });
        setOfflineCached(true);
        setCachedAt(cached.cachedAt);
      } else {
        setErr(error instanceof ApiError ? error.message : "Unable to load QR code.");
      }
    } finally {
      setLoadingQr(false);
    }
  };

  useEffect(() => {
    loadQr();
  }, [user?.id]);

  const handleRotate = async () => {
    setErr("");
    try {
      const res = await apiFetch<QrIdResponse>("/qr/my-id-token/rotate", { method: "POST" });
      setQrData(res);
      setOfflineCached(false);
      await saveOfflineQr({
        userId: res.volunteer.id,
        token: res.token,
        qrDataUri: res.qr_data_uri,
        qrVersion: res.qr_version,
        expiresAt: res.expires_at,
        graceUntil: res.grace_until,
        volunteer: res.volunteer
      });
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Rotation failed.");
    }
  };

  const handleSelfCheckIn = async (eventQrToken: string) => {
    setErr("");
    setCheckInMsg("");
    const submitWithCoords = async (lat?: number, lng?: number) => {
      try {
        const res = await apiFetch<{ message: string }>("/qr/self-checkin", {
          method: "POST",
          body: JSON.stringify({ qr_token: eventQrToken, lat, lng })
        });
        setCheckInMsg(res.message);
      } catch (error) {
        setErr(error instanceof ApiError ? error.message : "Self check-in failed.");
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => submitWithCoords(pos.coords.latitude, pos.coords.longitude),
        () => submitWithCoords(undefined, undefined),
        { timeout: 4000 }
      );
    } else {
      await submitWithCoords(undefined, undefined);
    }
  };

  const handleDownloadPng = () => {
    if (!qrData) return;
    const link = document.createElement("a");
    link.href = qrData.qr_data_uri;
    link.download = `sevaconnect-id-${qrData.volunteer.full_name.replace(/\s+/g, "-").toLowerCase()}.png`;
    link.click();
  };

  return (
    <PageTransition>
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("pages.qrTitle")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("pages.qrSubtitle")}
          </p>
        </div>
        {offlineCached && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            <WifiOff className="h-3.5 w-3.5" /> Offline Mode (Cached {formatIndianDate(cachedAt)})
          </span>
        )}
      </div>

      {err && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{err}</div>}
      {checkInMsg && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{checkInMsg}</div>}

      {loadingQr && !qrData ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : !qrData ? (
        <EmptyState
          title="Digital QR ID unavailable"
          description={err || "Your signed volunteer QR pass could not be loaded yet."}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Digital ID Card */}
          <AnimatedCard className="rounded-2xl border-2 border-teal-700 bg-white p-6 shadow-sm transition-shadow hover:shadow-md dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <img src="/logo.svg" alt="SevaConnect" className="h-10 w-10 rounded-lg" />
                <div>
                  <div className="text-sm font-bold text-teal-700 dark:text-teal-400">SevaConnect Foundation</div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-500">Official Volunteer ID</div>
                </div>
              </div>
              <StatusBadge value={qrData.volunteer.status} />
            </div>

            <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
              <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-inner">
                <img src={qrData.qr_data_uri} alt="Volunteer QR Code" className="h-44 w-44" />
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="text-lg font-bold">{qrData.volunteer.full_name}</div>
                <div className="text-slate-500">{qrData.volunteer.city || "India"} • {qrData.volunteer.phone}</div>
                <div>
                  <span className="font-semibold">Skills:</span>{" "}
                  {(qrData.volunteer.skills || []).join(", ") || "General"}
                </div>
                <div>
                  <span className="font-semibold">Emergency Contact:</span>{" "}
                  {qrData.volunteer.emergency_contact?.name || "—"} ({qrData.volunteer.emergency_contact?.phone || "—"})
                </div>
                <div className="flex items-center gap-1.5 pt-1 text-teal-700 dark:text-teal-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    QR v{qrData.qr_version} • Valid until {formatIndianDate(qrData.expires_at)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 no-print">
              <MotionButton
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Download className="h-3.5 w-3.5" /> Download QR PNG
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => downloadAuthenticatedFile("/reports/volunteers/me/id-card.pdf", "volunteer-id-card.pdf")}
                disabled={offlineCached}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-400 dark:text-teal-200 dark:hover:bg-teal-950/50"
              >
                <Download className="h-3.5 w-3.5" /> Official ID Card PDF
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => window.print()}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Print ID Card
              </MotionButton>
              <MotionButton
                type="button"
                onClick={handleRotate}
                disabled={offlineCached}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-700 dark:text-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Rotate &amp; Revoke Old QR
              </MotionButton>
            </div>
          </AnimatedCard>

          {/* Self Check-In via Event QR */}
          <AnimatedCard delay={0.06} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Event Self Check-In / Check-Out</h2>
            <p className="text-xs text-slate-500">
              Scan the event venue&apos;s QR code during the active event window. If geofence enforcement is enabled,
              your browser GPS location is verified automatically.
            </p>
            <QrScannerBox title="Scan Event Check-In QR" onScan={handleSelfCheckIn} />
          </AnimatedCard>
        </div>
      )}
    </div>
    </PageTransition>
  );
}
