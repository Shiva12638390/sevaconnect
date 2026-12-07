import React, { useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldAlert } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { validateResetPasswordForm } from "../../lib/validation";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const tokenId = useId();
  const passwordId = useId();

  const [token, setToken] = useState(params.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const check = validateResetPasswordForm(token, newPassword);
    setFieldErrors(check.errors);
    if (!check.valid) {
      setErr(check.firstError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>(
        "/auth/reset-password",
        { method: "POST", body: JSON.stringify({ token: token.trim(), new_password: newPassword }) },
        false
      );
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Reset failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full min-w-0 max-w-md py-6 sm:py-10">
        <Card>
          <CardContent className="p-6 sm:p-7">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary text-primary">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight">Set a New Password</h1>
                <p className="text-xs text-muted-foreground">
                  Paste your recovery token and choose a strong password.
                </p>
              </div>
            </div>

            {err && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{err}</span>
              </div>
            )}

            {msg && (
              <div
                aria-live="polite"
                className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{msg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-4">
              <div className="min-w-0">
                <Label htmlFor={tokenId} requiredMark>
                  Reset Token
                </Label>
                <Input
                  id={tokenId}
                  required
                  spellCheck={false}
                  autoComplete="off"
                  error={Boolean(fieldErrors.token)}
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value);
                    if (fieldErrors.token) setFieldErrors((p) => ({ ...p, token: "" }));
                  }}
                  onBlur={() => {
                    const check = validateResetPasswordForm(token, newPassword);
                    setFieldErrors((p) => ({ ...p, token: check.errors.token || "" }));
                  }}
                  className="font-mono text-xs"
                />
                {fieldErrors.token && (
                  <p className="mt-1 text-[11px] text-destructive">{fieldErrors.token}</p>
                )}
              </div>

              <div className="min-w-0">
                <Label htmlFor={passwordId} requiredMark>
                  New Password (8+ chars, letter + number)
                </Label>
                <div className="relative min-w-0">
                  <Input
                    id={passwordId}
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    error={Boolean(fieldErrors.newPassword)}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: "" }));
                    }}
                    onBlur={() => {
                      const check = validateResetPasswordForm(token, newPassword);
                      setFieldErrors((p) => ({ ...p, newPassword: check.errors.newPassword || "" }));
                    }}
                    className="pr-11"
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
                {fieldErrors.newPassword && (
                  <p className="mt-1 text-[11px] text-destructive">{fieldErrors.newPassword}</p>
                )}
              </div>

              <Button type="submit" loading={submitting} size="lg" className="w-full">
                Update Password
              </Button>
            </form>

            <p className="mt-5 text-center text-xs">
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Back to Sign In
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
