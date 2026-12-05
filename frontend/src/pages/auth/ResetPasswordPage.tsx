import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch, ApiError } from "../../api/client";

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
    try {
      const res = await apiFetch<{ message: string }>(
        "/auth/reset-password",
        { method: "POST", body: JSON.stringify({ token, new_password: newPassword }) },
        false
      );
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Reset failed.");
    }
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-bold">Set a New Password</h1>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Reset Token</label>
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">New Password</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          {err && <p className="text-xs text-rose-600">{err}</p>}
          {msg && <p className="text-xs text-emerald-600">{msg}</p>}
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
