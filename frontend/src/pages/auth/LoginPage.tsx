import React, { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  QrCode,
  ShieldAlert,
  ShieldCheck
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useAuth } from "../../contexts/AuthContext";
import { validateEmail, validateQrPin } from "../../lib/validation";

export function LoginPage() {
  const { t } = useTranslation();
  const { login, loginWithGoogle, loginWithQr } = useAuth();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const rawGoogleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const isGoogleConfigured = Boolean(
    rawGoogleClientId &&
      rawGoogleClientId.includes(".apps.googleusercontent.com") &&
      !rawGoogleClientId.toLowerCase().includes("your-google") &&
      !rawGoogleClientId.toLowerCase().includes("replace")
  );
  const [googleBtnReady, setGoogleBtnReady] = useState(false);

  const emailId = useId();
  const passwordId = useId();
  const qrPinId = useId();
  const forgotEmailId = useId();

  const [mode, setMode] = useState<"password" | "qr">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [qrToken, setQrToken] = useState("");
  const [qrPin, setQrPin] = useState("");
  const [showQrPin, setShowQrPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotErr, setForgotErr] = useState("");

  const redirectByRole = (role: string) => {
    if (role === "admin") navigate("/admin");
    else if (role === "coordinator") navigate("/coordinator");
    else navigate("/dashboard");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const nextErrors: Record<string, string> = {};
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;
    if (!password) nextErrors.password = "Password is required.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError(nextErrors.email || nextErrors.password);
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      redirectByRole(user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const nextErrors: Record<string, string> = {};
    if (!qrToken.trim()) nextErrors.qrToken = "Scan or paste your volunteer QR code first.";
    const pinErr = validateQrPin(qrPin);
    if (pinErr) nextErrors.qrPin = pinErr;
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError(nextErrors.qrToken || nextErrors.qrPin);
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginWithQr(qrToken.trim(), qrPin.trim());
      redirectByRole(user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "QR login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg("");
    setForgotErr("");
    const emailErr = validateEmail(forgotEmail);
    if (emailErr) {
      setForgotErr(emailErr);
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: forgotEmail.trim() })
      });
      setForgotMsg(res.message);
    } catch (err) {
      setForgotErr(err instanceof ApiError ? err.message : "Could not process request.");
    }
  };

  useEffect(() => {
    if (!isGoogleConfigured || !googleBtnRef.current) {
      setGoogleBtnReady(false);
      return;
    }

    let cancelled = false;
    let checkTimer: number | undefined;
    let observer: MutationObserver | undefined;

    const verifyRenderedButton = () => {
      if (cancelled || !googleBtnRef.current) return;
      const iframeOrBtn = googleBtnRef.current.querySelector("iframe, [role='button'], div > div");
      const rect = googleBtnRef.current.getBoundingClientRect();
      if (iframeOrBtn && rect.height >= 24 && rect.width >= 120) {
        setGoogleBtnReady(true);
      }
    };

    const initBtn = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      try {
        googleBtnRef.current.innerHTML = "";
        const containerWidth = Math.max(220, Math.min(360, googleBtnRef.current.clientWidth || 320));
        window.google.accounts.id.initialize({
          client_id: rawGoogleClientId,
          callback: async ({ credential }) => {
            try {
              const user = await loginWithGoogle(credential);
              redirectByRole(user.role);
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
        observer = new MutationObserver(() => verifyRenderedButton());
        observer.observe(googleBtnRef.current, { childList: true, subtree: true });
        checkTimer = window.setTimeout(() => {
          verifyRenderedButton();
          if (
            !cancelled &&
            googleBtnRef.current &&
            googleBtnRef.current.getBoundingClientRect().height < 24
          ) {
            setGoogleBtnReady(false);
          }
        }, 1200);
      } catch {
        if (!cancelled) setGoogleBtnReady(false);
      }
    };

    if (window.google?.accounts?.id) {
      initBtn();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-gsi="true"]');
      if (existingScript) {
        existingScript.addEventListener("load", initBtn, { once: true });
        existingScript.addEventListener("error", () => {
          if (!cancelled) setGoogleBtnReady(false);
        }, { once: true });
      } else {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleGsi = "true";
        script.onload = initBtn;
        script.onerror = () => {
          if (!cancelled) setGoogleBtnReady(false);
        };
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (checkTimer !== undefined) window.clearTimeout(checkTimer);
    };
  }, [isGoogleConfigured, rawGoogleClientId]);

  return (
    <PageTransition>
      <div className="mx-auto grid w-full min-w-0 max-w-5xl items-start gap-8 py-4 sm:py-8 lg:grid-cols-12 lg:items-center">
        {/* Left Brand Context Panel */}
        <AnimatedCard className="hidden space-y-6 rounded-3xl border border-border bg-gradient-to-br from-teal-950 via-teal-900 to-[#0a1d21] p-8 text-white shadow-lg lg:col-span-5 lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-950/60 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-200">
            <ShieldCheck className="h-3.5 w-3.5 text-ember-400" aria-hidden="true" />
            <span>Field-Ready Portal</span>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Coordinate shifts, verify hours, and serve locally.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-teal-100/80">
              Sign in with your SevaConnect credentials or scan your offline Volunteer QR ID with your 6-digit PIN at any drive site.
            </p>
          </div>

          <ul className="space-y-3 border-t border-white/15 pt-5 text-xs text-teal-50/90">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ember-400" aria-hidden="true" />
              <span>Discover vetted NGO initiatives within 5–50 km of your pincode.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
              <span>Offline-cached QR badges with Argon2id PIN protection.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>Verified service certificates and transparent attendance logs.</span>
            </li>
          </ul>
        </AnimatedCard>

        {/* Right Auth Card */}
        <Card className="mx-auto w-full max-w-md lg:col-span-7">
          <CardContent className="p-5 sm:p-7">
            <div className="mb-6 min-w-0 text-center">
              <img
                src="/logo.svg"
                alt="SevaConnect"
                className="mx-auto mb-3 h-12 w-12 rounded-xl shadow-sm"
              />
              <h1 className="text-xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                {t("auth.loginTitle")}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {t("auth.loginSubtitle")}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 flex min-w-0 items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{error}</span>
              </div>
            )}

            <div
              role="tablist"
              aria-label="Sign in method"
              className="mb-5 grid min-w-0 grid-cols-2 gap-1 rounded-xl bg-muted p-1 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "password"}
                onClick={() => {
                  setMode("password");
                  setError("");
                  setFieldErrors({});
                }}
                className={`relative min-h-[40px] min-w-0 truncate rounded-lg px-2 py-2 transition-colors ${
                  mode === "password"
                    ? "text-white"
                    : "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
                }`}
              >
                {mode === "password" && (
                  <motion.span
                    layoutId={reducedMotion ? undefined : "loginMethodTabIndicator"}
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-teal-700 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">Email &amp; Password</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "qr"}
                onClick={() => {
                  setMode("qr");
                  setError("");
                  setFieldErrors({});
                }}
                className={`relative inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 truncate rounded-lg px-2 py-2 transition-colors ${
                  mode === "qr"
                    ? "text-white"
                    : "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
                }`}
              >
                {mode === "qr" && (
                  <motion.span
                    layoutId={reducedMotion ? undefined : "loginMethodTabIndicator"}
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-teal-700 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <QrCode className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="relative z-10 truncate">QR + PIN</span>
              </button>
            </div>

            {mode === "password" ? (
              <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-4">
                <div className="min-w-0">
                  <Label htmlFor={emailId} requiredMark>
                    {t("auth.email")}
                  </Label>
                  <div className="relative min-w-0">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground sm:top-2.5"
                    />
                    <Input
                      id={emailId}
                      type="email"
                      autoComplete="email"
                      spellCheck={false}
                      required
                      error={Boolean(fieldErrors.email)}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: validateEmail(e.target.value) || "" }));
                      }}
                      onBlur={() => setFieldErrors((p) => ({ ...p, email: validateEmail(email) || "" }))}
                      placeholder="you@example.org"
                      className="pl-9"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] font-medium text-destructive">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="mb-1.5 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <Label htmlFor={passwordId} requiredMark className="mb-0">
                      {t("auth.password")}
                    </Label>
                    <button
                      type="button"
                      onClick={() => setForgotOpen((o) => !o)}
                      className="max-w-full shrink-0 text-right text-xs font-semibold text-primary hover:underline"
                    >
                      {t("auth.forgotPassword")}
                    </button>
                  </div>
                  <div className="relative min-w-0">
                    <KeyRound
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground sm:top-2.5"
                    />
                    <Input
                      id={passwordId}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      error={Boolean(fieldErrors.password)}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: e.target.value ? "" : "Password is required." }));
                      }}
                      onBlur={() =>
                        setFieldErrors((p) => ({ ...p, password: password ? "" : "Password is required." }))
                      }
                      className="pl-9 pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:top-0.5"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-[11px] font-medium text-destructive">{fieldErrors.password}</p>
                  )}
                </div>

                <Button type="submit" loading={submitting} className="w-full" size="lg">
                  {t("auth.signIn")}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleQrSubmit} noValidate className="min-w-0 space-y-4">
                <QrScannerBox
                  title="Scan or Upload Volunteer ID QR"
                  onScan={(tok) => {
                    setQrToken(tok);
                    setFieldErrors((p) => ({ ...p, qrToken: "" }));
                  }}
                />
                {qrToken && (
                  <div className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900 [overflow-wrap:anywhere] dark:bg-emerald-950/50 dark:text-emerald-200">
                    QR captured! Enter your 6+ digit QR PIN below.
                  </div>
                )}
                {fieldErrors.qrToken && (
                  <p className="text-[11px] font-medium text-destructive">{fieldErrors.qrToken}</p>
                )}

                <div className="min-w-0">
                  <Label htmlFor={qrPinId} requiredMark>
                    QR Security PIN (6–12 digits)
                  </Label>
                  <div className="relative min-w-0">
                    <Input
                      id={qrPinId}
                      type={showQrPin ? "text" : "password"}
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      error={Boolean(fieldErrors.qrPin)}
                      value={qrPin}
                      onChange={(e) => {
                        setQrPin(e.target.value);
                        if (fieldErrors.qrPin) setFieldErrors((p) => ({ ...p, qrPin: "" }));
                      }}
                      placeholder="Enter 6-digit PIN"
                      className="pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowQrPin((v) => !v)}
                      aria-label={showQrPin ? "Hide QR PIN" : "Show QR PIN"}
                      className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:top-0.5"
                    >
                      {showQrPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.qrPin && (
                    <p className="mt-1 text-[11px] font-medium text-destructive">{fieldErrors.qrPin}</p>
                  )}
                </div>

                <Button type="submit" loading={submitting} disabled={!qrToken} className="w-full" size="lg">
                  Verify QR &amp; Sign In
                </Button>
              </form>
            )}

            {forgotOpen && (
              <form
                onSubmit={handleForgot}
                noValidate
                className="mt-4 min-w-0 rounded-2xl border border-border bg-muted/50 p-3.5"
              >
                <Label htmlFor={forgotEmailId}>Reset Password</Label>
                <div className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
                  <Input
                    id={forgotEmailId}
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    error={Boolean(forgotErr)}
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      setForgotErr("");
                    }}
                    placeholder="Enter your email"
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" size="sm" className="h-10 shrink-0 rounded-xl px-4">
                    Send
                  </Button>
                </div>
                {forgotErr && <p className="mt-1.5 text-xs text-destructive">{forgotErr}</p>}
                {forgotMsg && (
                  <p aria-live="polite" className="mt-2 text-xs text-primary [overflow-wrap:anywhere]">
                    {forgotMsg}
                  </p>
                )}
              </form>
            )}

            {isGoogleConfigured && (
              <div
                className={
                  googleBtnReady
                    ? "mt-4 flex w-full min-w-0 flex-col items-center gap-2 overflow-hidden"
                    : "pointer-events-none h-0 overflow-hidden opacity-0"
                }
                aria-hidden={!googleBtnReady}
              >
                <div className="flex w-full items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <div ref={googleBtnRef} className="max-w-full" />
              </div>
            )}

            <p className="mt-5 text-center text-xs text-muted-foreground [overflow-wrap:anywhere]">
              {t("auth.noAccount")}{" "}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                {t("auth.registerCta")}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
