import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, KeyRound, Mail, QrCode, ShieldAlert } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { useAuth } from "../../contexts/AuthContext";
import { validateEmail, validateQrPin } from "../../lib/validation";

export function LoginPage() {
  const { t } = useTranslation();
  const { login, loginWithGoogle, loginWithQr } = useAuth();
  const navigate = useNavigate();
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const [mode, setMode] = useState<"password" | "qr">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [qrToken, setQrToken] = useState("");
  const [qrPin, setQrPin] = useState("");
  const [showQrPin, setShowQrPin] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      if (user.role === "admin") navigate("/admin");
      else if (user.role === "coordinator") navigate("/coordinator");
      else navigate("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg("");
    const emailErr = validateEmail(forgotEmail);
    if (emailErr) {
      setForgotMsg(emailErr);
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: forgotEmail.trim() })
      });
      setForgotMsg(res.message);
    } catch (err) {
      setForgotMsg(err instanceof ApiError ? err.message : "Could not process request.");
    }
  };

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const initBtn = () => {
      if (!window.google || !googleBtnRef.current) return;
      const containerWidth = Math.max(220, Math.min(360, googleBtnRef.current.clientWidth || 320));
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          try {
            const user = await loginWithGoogle(credential);
            if (user.role === "admin") navigate("/admin");
            else if (user.role === "coordinator") navigate("/coordinator");
            else navigate("/dashboard");
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Google sign in failed.");
          }
        }
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: String(containerWidth)
      });
    };

    if (window.google) {
      initBtn();
    } else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initBtn;
      document.head.appendChild(script);
    }
  }, [googleClientId]);

  const quickFill = (demoEmail: string) => {
    if (!import.meta.env.DEV) return;
    setEmail(demoEmail);
    setPassword("Password123!");
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-md py-6 sm:py-8">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 min-w-0 text-center">
          <img src="/logo.svg" alt="SevaConnect" className="mx-auto mb-3 h-12 w-12 rounded-xl" />
          <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t("auth.loginTitle")}</h1>
          <p className="mt-1 text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
            {t("auth.loginSubtitle")}
          </p>
        </div>

        {error && (
          <div className="mb-4 flex min-w-0 items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{error}</span>
          </div>
        )}

        <div className="mb-4 grid min-w-0 grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-950">
          <button
            type="button"
            onClick={() => {
              setMode("password");
              setError("");
            }}
            className={`min-w-0 truncate rounded-lg px-2 py-1.5 transition ${
              mode === "password" ? "bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300" : "text-slate-500"
            }`}
          >
            Email &amp; Password
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("qr");
              setError("");
            }}
            className={`inline-flex min-w-0 items-center justify-center gap-1 truncate rounded-lg px-2 py-1.5 transition ${
              mode === "qr" ? "bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300" : "text-slate-500"
            }`}
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">QR + PIN</span>
          </button>
        </div>

        {mode === "password" ? (
          <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium">{t("auth.email")}</label>
              <div className="relative min-w-0">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya.sharma@example.org"
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="mb-1 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <label className="min-w-0 text-xs font-medium">{t("auth.password")}</label>
                <button
                  type="button"
                  onClick={() => setForgotOpen((o) => !o)}
                  className="max-w-full shrink-0 text-right text-xs font-medium text-teal-700 hover:underline [overflow-wrap:anywhere] dark:text-teal-400"
                >
                  {t("auth.forgotPassword")}
                </button>
              </div>
              <div className="relative min-w-0">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? t("common.loading") : t("auth.signIn")}
            </button>
          </form>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              const pinErr = validateQrPin(qrPin);
              if (pinErr) {
                setError(pinErr);
                return;
              }
              setSubmitting(true);
              try {
                const user = await loginWithQr(qrToken.trim(), qrPin.trim());
                if (user.role === "admin") navigate("/admin");
                else if (user.role === "coordinator") navigate("/coordinator");
                else navigate("/dashboard");
              } catch (err) {
                setError(err instanceof ApiError ? err.message : "QR login failed.");
              } finally {
                setSubmitting(false);
              }
            }}
            className="min-w-0 space-y-4"
          >
            <QrScannerBox title="Scan or Upload Volunteer ID QR" onScan={(tok) => setQrToken(tok)} />
            {qrToken && (
              <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800 [overflow-wrap:anywhere] dark:bg-emerald-950/50 dark:text-emerald-200">
                QR captured! Enter your 6+ digit QR PIN below.
              </div>
            )}
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium">QR Security PIN (6+ digits)</label>
              <div className="relative min-w-0">
                <input
                  type={showQrPin ? "text" : "password"}
                  required
                  pattern="\d{6,12}"
                  value={qrPin}
                  onChange={(e) => setQrPin(e.target.value)}
                  placeholder="e.g. 123456"
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setShowQrPin((v) => !v)}
                  aria-label={showQrPin ? "Hide QR PIN" : "Show QR PIN"}
                  className="absolute right-2.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {showQrPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting || !qrToken}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? t("common.loading") : "Verify QR & Sign In"}
            </button>
          </form>
        )}

        {forgotOpen && (
          <form
            onSubmit={handleForgot}
            className="mt-4 min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="mb-2 text-xs font-semibold">Reset Password</div>
            <div className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="Enter your email"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Send
              </button>
            </div>
            {forgotMsg && (
              <p className="mt-2 text-xs text-teal-700 [overflow-wrap:anywhere] dark:text-teal-400">{forgotMsg}</p>
            )}
          </form>
        )}

        {googleClientId ? (
          <div className="mt-4 flex w-full min-w-0 justify-center overflow-hidden">
            <div ref={googleBtnRef} className="max-w-full" />
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-center text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:border-slate-800">
            Google Sign-In activates automatically once <code>VITE_GOOGLE_CLIENT_ID</code> &amp;{" "}
            <code>GOOGLE_CLIENT_ID</code> are set.
          </div>
        )}

        {import.meta.env.DEV && (
          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Seeded Demo Quick Fill (Password123!)
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => quickFill("admin@sevaconnect.org")}
                className="truncate rounded-lg border border-slate-200 px-2 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => quickFill("coord.north@sevaconnect.org")}
                className="truncate rounded-lg border border-slate-200 px-2 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Coordinator
              </button>
              <button
                type="button"
                onClick={() => quickFill("priya.sharma@example.org")}
                className="truncate rounded-lg border border-slate-200 px-2 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Volunteer
              </button>
            </div>
          </div>
        )}

        <p className="mt-5 text-center text-xs text-slate-500 [overflow-wrap:anywhere]">
          {t("auth.noAccount")}{" "}
          <Link to="/register" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t("auth.registerCta")}
          </Link>
        </p>
      </div>
    </div>
  );
}
