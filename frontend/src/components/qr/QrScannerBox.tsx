import { useEffect, useId, useRef, useState } from "react";
import type { Html5Qrcode as Html5QrcodeType } from "html5-qrcode";
import { Camera, CameraOff, Upload } from "lucide-react";

interface QrScannerBoxProps {
  onScan: (decodedText: string) => void;
  title?: string;
}

export function QrScannerBox({ onScan, title = "Scan QR Code" }: QrScannerBoxProps) {
  const regionId = useId().replace(/:/g, "_");
  const scannerRef = useRef<Html5QrcodeType | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [loadingScanner, setLoadingScanner] = useState(false);
  const [manualText, setManualText] = useState("");
  const [scanError, setScanError] = useState("");

  const stopCamera = async () => {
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

  const startCamera = async () => {
    setScanError("");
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
    } catch {
      setCameraActive(false);
      setScanError("Camera unavailable or permission denied. Use QR image upload or token paste below.");
    } finally {
      setLoadingScanner(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanError("");
    setLoadingScanner(true);
    try {
      if (cameraActive) {
        await stopCamera();
      }
      const { Html5Qrcode } = await import("html5-qrcode");
      const instance = new Html5Qrcode(regionId);
      const decoded = await instance.scanFile(file, true);
      await instance.clear();
      onScan(decoded);
    } catch {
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
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <CameraOff className="h-3.5 w-3.5" /> Stop Camera
            </button>
          )}
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
            <Upload className="h-3.5 w-3.5" /> Upload QR Image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </label>
        </div>
      </div>

      <div id={regionId} className={cameraActive ? "overflow-hidden rounded-lg" : "hidden"} />

      {scanError && <div className="text-xs text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">{scanError}</div>}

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
