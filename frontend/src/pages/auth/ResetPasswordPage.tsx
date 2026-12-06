import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch, ApiError } from "../../api/client";
import { validateResetPasswordForm } from "../../lib/validation";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const check = validateResetPasswordForm(token, newPassword);
    if (!check.valid) {
      setErr(check.firstError);
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>(
        "/auth/reset-password",
        { method: "POST", body: JSON.stringify({ token: token.trim(), new_password: newPassword }) },
        false
      );
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Reset failed.");
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-md py-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-bold">Set a New Password</h1>
        <form onSubmit={handleSubmit} className="mt-4 min-w-0 space-y-4">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium">Reset Token</label>
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium">New Password</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 pr-10 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          {err && <p className="text-xs text-rose-600 [overflow-wrap:anywhere]">{err}</p>}
          {msg && <p className="text-xs text-emerald-600 [overflow-wrap:anywhere]">{msg}</p>}
          <button type="submit" className="w-full rounded-xl bg-teal-700 py-2 text-sm font-semibold text-white">
            Update Password
          </button>
        </form>
        <p className="mt-4 text-center text-xs">
          <Link to="/login" className="text-teal-700 hover:underline dark:text-teal-400">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
