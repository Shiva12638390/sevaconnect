import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
import { AuthLenisStage } from "../../components/auth/AuthLenisStage";
import { CommunityFigureBackdrop } from "../../components/auth/CommunityFigureBackdrop";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../components/ui/ToastProvider";
import {
  loginSchema,
  qrLoginSchema,
  validateEmail,
  validateQrPin,
  VALIDATION_LIMITS,
  zodToValidationResult
} from "../../lib/schemas";

export function LoginPage() {
  const { t } = useTranslation();
  const { login, loginWithGoogle, loginWithQr } = useAuth();
  const { toast } = useToast();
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
  const [passwordSubmitTried, setPasswordSubmitTried] = useState(false);
  const [qrSubmitTried, setQrSubmitTried] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotErr, setForgotErr] = useState("");

  const loginCheck = zodToValidationResult(loginSchema, { email, password });
  const qrCheck = zodToValidationResult(qrLoginSchema, { qrToken, qrPin });

  const redirectByRole = (role: string) => {
    if (role === "admin") navigate("/admin");
    else if (role === "coordinator") navigate("/coordinator");
    else navigate("/dashboard");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPasswordSubmitTried(true);
    setFieldErrors(loginCheck.errors);
    if (!loginCheck.valid) {
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast({ message: `Welcome back, ${user.full_name}!`, tone: "success" });
      redirectByRole(user.role);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Sign in failed. Please check your details and try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setQrSubmitTried(true);
    setFieldErrors(qrCheck.errors);
    if (!qrCheck.valid) {
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginWithQr(qrToken.trim(), qrPin.trim());
      toast({ message: `Signed in via QR as ${user.full_name}`, tone: "success" });
      redirectByRole(user.role);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "QR sign-in failed. Please verify your QR pass and PIN.";
      setError(msg);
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
      toast({ message: res.message, tone: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not process request.";
      setForgotErr(msg);
      toast({ message: msg, tone: "error" });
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
    <AuthLenisStage>
      <CommunityFigureBackdrop />
      <PageTransition>
        <div
          id="login-stage"
          className="relative z-10 mx-auto grid min-h-[calc(100svh-5rem)] w-full min-w-0 max-w-5xl items-end gap-8 py-6 sm:py-10 lg:grid-cols-12 lg:items-center"
        >
        {/* Left Brand Context Panel */}
        <AnimatedCard className="hidden space-y-6 rounded-3xl border border-white/15 bg-[#0B1416]/75 p-8 text-[#F5F7F7] shadow-2xl backdrop-blur-md lg:col-span-5 lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3FBFAD]/40 bg-[#0B0F10]/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#3FBFAD]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F28C28]" aria-hidden="true" />
            <span>Volunteer &amp; Coordinator Access</span>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              Coordinate shifts, verify hours, and serve locally.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
              Sign in with your SevaConnect credentials or verify with your Volunteer ID badge and 6-digit security PIN.
            </p>
          </div>

          <ul className="space-y-3 border-t border-white/15 pt-5 text-sm text-slate-100">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F28C28]" aria-hidden="true" />
              <span>Discover vetted NGO initiatives within 5–50 km of your pincode.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#3FBFAD]" aria-hidden="true" />
              <span>Offline-ready digital ID badges with PIN security.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>Verified service hours and clean PDF certificates.</span>
            </li>
          </ul>
        </AnimatedCard>

        {/* Right Auth Card — leaves upper showcase window open on mobile so the glowing heart & people shine clearly */}
        <div className="mx-auto w-full max-w-md pt-60 sm:pt-72 lg:col-span-7 lg:pt-0">
          <Card className="w-full border-white/25 bg-white/90 shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-[#0D1A1E]/85">
            <CardContent className="p-6 sm:p-8">
              <div className="mb-6 min-w-0 text-center">
                <img
                  src="/logo.svg"
                  alt="SevaConnect"
                  className="mx-auto mb-3 h-12 w-12 rounded-xl shadow-sm"
                />
                <h1 className="text-xl font-extrabold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-2xl">
                  Sign in to SevaConnect
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  Access your shifts, attendance check-in, and verified impact records.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex min-w-0 items-start gap-2 rounded-xl border border-rose-400/50 bg-rose-50 p-3 text-xs font-medium text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-100"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{error}</span>
                </div>
              )}

              <div
                role="tablist"
                aria-label="Sign in method"
                className="mb-5 grid min-w-0 grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted p-1 text-xs font-bold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "password"}
                  onClick={() => {
                    setMode("password");
                    setError("");
                    setFieldErrors({});
                    setPasswordSubmitTried(false);
                    setQrSubmitTried(false);
                  }}
                  className={`relative min-h-[42px] min-w-0 truncate rounded-lg px-2 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                    mode === "password"
                      ? "text-white dark:text-[#06201C]"
                      : "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
                  }`}
                >
                  {mode === "password" && (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "loginMethodTabIndicator"}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-lg bg-[#0A5C53] shadow-sm dark:bg-[#3FBFAD]"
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
                    setPasswordSubmitTried(false);
                    setQrSubmitTried(false);
                  }}
                  className={`relative inline-flex min-h-[42px] min-w-0 items-center justify-center gap-1.5 truncate rounded-lg px-2 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                    mode === "qr"
                      ? "text-white dark:text-[#06201C]"
                      : "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white"
                  }`}
                >
                  {mode === "qr" && (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "loginMethodTabIndicator"}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-lg bg-[#0A5C53] shadow-sm dark:bg-[#3FBFAD]"
                      aria-hidden="true"
                    />
                  )}
                  <QrCode className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="relative z-10 truncate">QR + PIN</span>
                </button>
              </div>

              <AnimatePresence mode="wait">
                {mode === "password" ? (
                  <motion.form
                    key="password-tab-panel"
                    initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    onSubmit={handleSubmit}
                    noValidate
                    className="min-w-0 space-y-4"
                  >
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
                            if (fieldErrors.email || passwordSubmitTried) {
                              setFieldErrors((p) => ({ ...p, email: validateEmail(e.target.value) || "" }));
                            }
                          }}
                          onBlur={() => {
                            if (email.trim() || passwordSubmitTried) {
                              setFieldErrors((p) => ({ ...p, email: validateEmail(email) || "" }));
                            }
                          }}
                          placeholder="you@example.org"
                          className="pl-9 focus-visible:ring-[#3FBFAD]"
                        />
                      </div>
                      {fieldErrors.email && (
                        <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.email}</p>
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
                          className="max-w-full shrink-0 text-right text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD]"
                        >
                          Forgot password?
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
                            if (fieldErrors.password || passwordSubmitTried) {
                              setFieldErrors((p) => ({ ...p, password: e.target.value ? "" : "Password is required." }));
                            }
                          }}
                          onBlur={() => {
                            if (passwordSubmitTried) {
                              setFieldErrors((p) => ({ ...p, password: password ? "" : "Password is required." }));
                            }
                          }}
                          className="pl-9 pr-11 focus-visible:ring-[#3FBFAD]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] sm:top-0.5"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.password}</p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      loading={submitting}
                      disabled={submitting || (passwordSubmitTried && !loginCheck.valid)}
                      className="w-full"
                      size="lg"
                    >
                      Sign in
                    </Button>
                  </motion.form>
                ) : (
                  <motion.form
                    key="qr-tab-panel"
                    initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    onSubmit={handleQrSubmit}
                    noValidate
                    className="min-w-0 space-y-4"
                  >
                    <QrScannerBox
                      title="Scan or Upload Volunteer ID QR"
                      onScan={(tok) => {
                        setQrToken(tok);
                        setFieldErrors((p) => ({ ...p, qrToken: "" }));
                      }}
                    />
                    {qrToken && (
                      <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 [overflow-wrap:anywhere] dark:bg-emerald-950/50 dark:text-emerald-200">
                        QR captured. Enter your 6-digit PIN below.
                      </div>
                    )}
                    {fieldErrors.qrToken && (
                      <p className="text-xs font-medium text-destructive">{fieldErrors.qrToken}</p>
                    )}

                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Label htmlFor={qrPinId} requiredMark className="mb-0">
                          Security PIN (6–12 digits)
                        </Label>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {qrPin.length}/{VALIDATION_LIMITS.pinMax}
                        </span>
                      </div>
                      <div className="relative min-w-0">
                        <Input
                          id={qrPinId}
                          type={showQrPin ? "text" : "password"}
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={VALIDATION_LIMITS.pinMax}
                          required
                          error={Boolean(fieldErrors.qrPin)}
                          value={qrPin}
                          onChange={(e) => {
                            setQrPin(e.target.value);
                            if (fieldErrors.qrPin || qrSubmitTried) {
                              setFieldErrors((p) => ({ ...p, qrPin: validateQrPin(e.target.value) || "" }));
                            }
                          }}
                          onBlur={() => {
                            if (qrPin.trim() || qrSubmitTried) {
                              setFieldErrors((p) => ({ ...p, qrPin: validateQrPin(qrPin) || "" }));
                            }
                          }}
                          placeholder="Enter 6-digit PIN"
                          className="pr-11 focus-visible:ring-[#3FBFAD]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowQrPin((v) => !v)}
                          aria-label={showQrPin ? "Hide PIN" : "Show PIN"}
                          className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] sm:top-0.5"
                        >
                          {showQrPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.qrPin && (
                        <p className="mt-1.5 text-xs font-medium text-destructive">{fieldErrors.qrPin}</p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      loading={submitting}
                      disabled={submitting || (qrSubmitTried && !qrCheck.valid)}
                      className="w-full"
                      size="lg"
                    >
                      Verify QR &amp; Sign in
                    </Button>
                  </motion.form>
                )}
              </AnimatePresence>

              {forgotOpen && (
                <form
                  onSubmit={handleForgot}
                  noValidate
                  className="mt-4 min-w-0 rounded-2xl border border-border bg-muted/50 p-3.5"
                >
                  <Label htmlFor={forgotEmailId} requiredMark className="text-xs">
                    Reset password via email
                  </Label>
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
                      className="min-w-0 flex-1 focus-visible:ring-[#3FBFAD]"
                    />
                    <Button type="submit" size="sm" className="h-10 shrink-0 rounded-xl px-4">
                      Send link
                    </Button>
                  </div>
                  {forgotErr && <p className="mt-1.5 text-xs font-medium text-destructive">{forgotErr}</p>}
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
                      ? "mt-4 flex w-full min-w-0 flex-col items-center gap-3 overflow-hidden"
                      : "pointer-events-none h-0 overflow-hidden opacity-0"
                  }
                  aria-hidden={!googleBtnReady}
                >
                  <div className="flex w-full items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div
                    ref={googleBtnRef}
                    style={{ colorScheme: "light" }}
                    className="flex min-h-[40px] w-full max-w-[320px] items-center justify-center rounded-full border border-slate-300 bg-white text-[#1F1F1F] shadow-sm"
                  />
                </div>
              )}

              <p className="mt-6 text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
                New volunteer?{" "}
                <Link to="/register" className="font-semibold text-primary hover:underline">
                  Apply to volunteer
                </Link>
              </p>
            </CardContent>
          </Card>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full border border-white/15 bg-[#0B1416]/70 px-4 py-2 text-xs text-slate-200 backdrop-blur-md">
            <span>Need help signing in?</span>
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="font-semibold text-[#7CE8DA] hover:text-[#F28C28] hover:underline"
            >
              Reset password
            </button>
            <Link to="/nearby" className="font-semibold text-[#7CE8DA] hover:text-[#F28C28] hover:underline">
              Browse nearby opportunities
            </Link>
          </div>
        </div>
      </div>
    </PageTransition>
    </AuthLenisStage>
  );
}
