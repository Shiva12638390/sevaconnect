import { useEffect, useId, useRef, useState } from "react";
import type { Html5Qrcode as Html5QrcodeType } from "html5-qrcode";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  ShieldAlert,
  Upload,
  XCircle
} from "lucide-react";

export interface QrVerificationState {
  status: "idle" | "verified" | "error";
  message?: string;
}

interface QrScannerBoxProps {
  onScan: (decodedText: string) => void;
  title?: string;
  verificationState?: QrVerificationState;
}

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: ImageBitmap | HTMLImageElement | HTMLCanvasElement): Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

type CameraPermissionState = "unknown" | "granted" | "prompt" | "denied";

async function loadImageForCanvas(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(bitmap, dx, dy, dw, dh),
        cleanup: () => bitmap.close()
      };
    } catch {
      // Fall through to HTMLImageElement loader
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not load selected image"));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(img, dx, dy, dw, dh),
      cleanup: () => URL.revokeObjectURL(url)
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function decodeWithBarcodeDetector(file: File): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;

  try {
    if (typeof Ctor.getSupportedFormats === "function") {
      const supported = await Ctor.getSupportedFormats();
      if (!supported.includes("qr_code")) return null;
    }
    const detector = new Ctor({ formats: ["qr_code"] });
    const loaded = await loadImageForCanvas(file);
    try {
      const canvas = document.createElement("canvas");
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(loaded.width, loaded.height, 1));
      const w = Math.max(1, Math.round(loaded.width * scale));
      const h = Math.max(1, Math.round(loaded.height * scale));
      const pad = 20;
      canvas.width = w + pad * 2;
      canvas.height = h + pad * 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      loaded.draw(ctx, pad, pad, w, h);
      const detected = await detector.detect(canvas);
      const val = detected.find((item) => Boolean(item.rawValue?.trim()))?.rawValue?.trim();
      return val || null;
    } finally {
      loaded.cleanup();
    }
  } catch {
    return null;
  }
}

async function decodeWithHtml5Offscreen(file: File, baseId: string): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const host = document.createElement("div");
  host.id = `${baseId}_file_${Date.now()}`;
  host.style.position = "fixed";
  host.style.left = "-9999px";
  host.style.top = "-9999px";
  host.style.width = "1px";
  host.style.height = "1px";
  host.style.overflow = "hidden";
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);

  try {
    const { Html5Qrcode } = await import("html5-qrcode");
    const instance = new Html5Qrcode(host.id);
    try {
      const decoded = await instance.scanFile(file, false);
      return decoded?.trim() || null;
    } finally {
      try {
        await instance.clear();
      } catch {
        // Ignore cleanup failure
      }
    }
  } catch {
    return null;
  } finally {
    host.remove();
  }
}

async function decodeWithJsQrCanvas(file: File): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const jsQR = (await import("jsqr")).default;
  const loaded = await loadImageForCanvas(file);
  try {
    const passes = [
      { maxDim: 1200, grayscaleContrast: false, quietPad: 24 },
      { maxDim: 800, grayscaleContrast: true, quietPad: 28 },
      { maxDim: 500, grayscaleContrast: true, quietPad: 20 }
    ];

    for (const pass of passes) {
      const scale = Math.min(1, pass.maxDim / Math.max(loaded.width, loaded.height, 1));
      const drawW = Math.max(1, Math.round(loaded.width * scale));
      const drawH = Math.max(1, Math.round(loaded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = drawW + pass.quietPad * 2;
      canvas.height = drawH + pass.quietPad * 2;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      loaded.draw(ctx, pass.quietPad, pass.quietPad, drawW, drawH);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (pass.grayscaleContrast) {
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          // Gentle S-curve contrast boost while preserving anti-aliased finder edges
          const boosted = lum < 128 ? Math.max(0, lum * 0.72) : Math.min(255, 255 - (255 - lum) * 0.72);
          d[i] = boosted;
          d[i + 1] = boosted;
          d[i + 2] = boosted;
        }
      }

      const result = jsQR(imgData.data, canvas.width, canvas.height, {
        inversionAttempts: "attemptBoth"
      });
      if (result?.data?.trim()) {
        return result.data.trim();
      }
    }
    return null;
  } finally {
    loaded.cleanup();
  }
}

export function QrScannerBox({
  onScan,
  title = "Scan QR Code",
  verificationState
}: QrScannerBoxProps) {
  const regionId = useId().replace(/:/g, "_");
  const scannerRef = useRef<Html5QrcodeType | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [loadingScanner, setLoadingScanner] = useState(false);
  const [manualText, setManualText] = useState("");
  const [scanError, setScanError] = useState("");
  const [errorKind, setErrorKind] = useState<"none" | "denied" | "not_found" | "generic">("none");
  const [permissionState, setPermissionState] = useState<CameraPermissionState>("unknown");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);

  const isSecureContext =
    typeof window === "undefined" ? true : Boolean(window.isSecureContext);

  useEffect(() => {
    let active = true;
    let statusObj: PermissionStatus | null = null;
    const handlePermChange = () => {
      if (active && statusObj) {
        setPermissionState(statusObj.state as CameraPermissionState);
      }
    };

    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "camera" as PermissionName })
        .then((status) => {
          if (!active) return;
          statusObj = status;
          setPermissionState(status.state as CameraPermissionState);
          status.addEventListener?.("change", handlePermChange);
        })
        .catch(() => {
          // Permissions API for camera is unsupported on Safari/Firefox
        });
    }

    return () => {
      active = false;
      statusObj?.removeEventListener?.("change", handlePermChange);
    };
  }, []);

  const stopCamera = async () => {
    if (videoTrackRef.current) {
      try {
        if (torchEnabled) {
          await videoTrackRef.current.applyConstraints({
            advanced: [{ torch: false } as MediaTrackConstraintSet & { torch?: boolean }]
          });
        }
      } catch {
        // Ignore torch reset errors
      }
      videoTrackRef.current = null;
    }
    setTorchEnabled(false);
    setTorchSupported(false);

    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const inspectActiveTrackForTorch = () => {
    if (typeof document === "undefined") return;
    const videoEl = document.getElementById(regionId)?.querySelector("video");
    const stream = videoEl?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()?.[0] ?? null;
    videoTrackRef.current = track;
    if (track && typeof track.getCapabilities === "function") {
      const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
      setTorchSupported(Boolean(caps?.torch));
    } else {
      setTorchSupported(false);
    }
  };

  const toggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet & { torch?: boolean }]
      });
      setTorchEnabled(next);
    } catch {
      setScanError("Flashlight torch toggle is not supported by this camera.");
      setErrorKind("generic");
    }
  };

  const startCamera = async () => {
    setScanError("");
    setErrorKind("none");

    if (!isSecureContext) {
      setErrorKind("generic");
      setScanError(
        "Live camera scanning is blocked on non-HTTPS origins. Open this page via HTTPS (or localhost), or upload a QR image below."
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorKind("not_found");
      setScanError("No camera interface is available in this browser. Upload a QR image or paste the token.");
      return;
    }

    setLoadingScanner(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const instance = new Html5Qrcode(regionId);
      scannerRef.current = instance;
      setCameraActive(true);
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          onScan(decodedText);
        },
        () => {}
      );
      setPermissionState("granted");
      setTimeout(inspectActiveTrackForTorch, 250);
    } catch (err) {
      await stopCamera();
      const errName = err instanceof Error ? err.name : "";
      const errMsg = err instanceof Error ? err.message : String(err || "");
      if (
        errName === "NotAllowedError" ||
        errName === "PermissionDeniedError" ||
        /permission|denied/i.test(errMsg)
      ) {
        setPermissionState("denied");
        setErrorKind("denied");
        setScanError(
          "Camera permission was denied. Enable camera access in your browser site settings and retry, or upload a QR image below."
        );
      } else if (
        errName === "NotFoundError" ||
        errName === "DevicesNotFoundError" ||
        /not found|no camera/i.test(errMsg)
      ) {
        setErrorKind("not_found");
        setScanError(
          "No camera device was detected on this device. Use QR image upload or paste the signed token."
        );
      } else {
        setErrorKind("generic");
        setScanError(
          "Camera could not be started (another app may be using it). Use QR image upload or paste the signed token below."
        );
      }
    } finally {
      setLoadingScanner(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setScanError("");
    setErrorKind("none");
    setLoadingScanner(true);

    try {
      if (cameraActive) {
        await stopCamera();
      }
      const fromNative = await decodeWithBarcodeDetector(file);
      if (fromNative) {
        onScan(fromNative);
        return;
      }

      const fromHtml5 = await decodeWithHtml5Offscreen(file, regionId);
      if (fromHtml5) {
        onScan(fromHtml5);
        return;
      }

      const fromJsQr = await decodeWithJsQrCanvas(file);
      if (fromJsQr) {
        onScan(fromJsQr);
        return;
      }

      setErrorKind("generic");
      setScanError(
        "Could not decode a QR code from the selected image. Ensure the QR code is crisp, well-lit, and uncropped."
      );
    } catch {
      setErrorKind("generic");
      setScanError("Could not decode a QR code from the selected image.");
    } finally {
      setLoadingScanner(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold">{title}</span>
        <div className="flex flex-wrap gap-2">
          {!cameraActive ? (
            <button
              type="button"
              disabled={loadingScanner}
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <Camera className="h-3.5 w-3.5" /> {loadingScanner ? "Starting..." : "Start Camera"}
            </button>
          ) : (
            <>
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    torchEnabled
                      ? "border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-100"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  {torchEnabled ? (
                    <FlashlightOff className="h-3.5 w-3.5" />
                  ) : (
                    <Flashlight className="h-3.5 w-3.5" />
                  )}
                  {torchEnabled ? "Torch Off" : "Torch On"}
                </button>
              )}
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <CameraOff className="h-3.5 w-3.5" /> Stop Camera
              </button>
            </>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
            <Upload className="h-3.5 w-3.5" /> Upload QR Image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </label>
        </div>
      </div>

      {!isSecureContext && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Insecure HTTP connection detected: browsers block camera access on non-HTTPS URLs (except localhost). Use{" "}
            <strong>Upload QR Image</strong> or paste the signed payload below.
          </span>
        </div>
      )}

      {permissionState === "denied" && !scanError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Camera permission is currently blocked in browser settings. Enable camera access for this site or upload a QR screenshot.
          </span>
        </div>
      )}

      <div id={regionId} className={cameraActive ? "overflow-hidden rounded-lg" : "hidden"} />

      {scanError && (
        <div
          role="alert"
          className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs [overflow-wrap:anywhere] ${
            errorKind === "denied"
              ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              : errorKind === "not_found"
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          }`}
        >
          {errorKind === "denied" ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{scanError}</span>
        </div>
      )}

      {verificationState && verificationState.status !== "idle" && (
        <div
          role={verificationState.status === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs font-medium [overflow-wrap:anywhere] ${
            verificationState.status === "verified"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
              : "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100"
          }`}
        >
          {verificationState.status === "verified" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span>
            {verificationState.status === "verified"
              ? verificationState.message || "QR verified successfully."
              : verificationState.message || "QR verification failed."}
          </span>
        </div>
      )}

      <div className="flex min-w-0 gap-2">
        <input
          aria-label="Paste signed QR payload"
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder="Or paste signed QR payload..."
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="button"
          onClick={() => {
            if (manualText.trim()) {
              onScan(manualText.trim());
              setManualText("");
            }
          }}
          className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Submit
        </button>
      </div>
    </div>
  );
}
