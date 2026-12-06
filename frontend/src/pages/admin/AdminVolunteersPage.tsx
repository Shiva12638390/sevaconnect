import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileText, Hourglass, Search, ShieldCheck, Users } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile, fetchPrivateBlobUrl } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { ConfirmDialog } from "../../components/shared/ConfirmDialog";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { User } from "../../types";

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" }
];

const BACKGROUND_OPTIONS = [
  { value: "not_required", label: "Not Required" },
  { value: "pending", label: "Pending" },
  { value: "in_progress", label: "In Progress" },
  { value: "cleared", label: "Cleared" },
  { value: "flagged", label: "Flagged" }
];

export function AdminVolunteersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRevokeUser, setConfirmRevokeUser] = useState<User | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async (overrides?: { status?: string; q?: string }) => {
    setLoading(true);
    const activeStatus = overrides?.status ?? statusFilter;
    const activeQ = overrides?.q ?? q;
    const params = new URLSearchParams();
    if (activeStatus && activeStatus !== "all") params.set("status", activeStatus);
    if (activeQ.trim()) params.set("q", activeQ.trim());
    try {
      const res = await apiFetch<{ items: User[] }>(`/volunteers?${params.toString()}`);
      setVolunteers(res.items);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to load volunteers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const stats = useMemo(() => {
    let pendingCount = 0;
    let clearedCount = 0;
    for (const v of volunteers) {
      if (v.status === "pending") pendingCount += 1;
      if (v.background_check_status === "cleared") clearedCount += 1;
    }
    return { pendingCount, clearedCount };
  }, [volunteers]);

  const updateStatus = async (id: string, status: string) => {
    setErr("");
    setMsg("");
    setBusyId(id);
    try {
      await apiFetch(`/volunteers/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason: `Updated to ${status} by Admin` })
      });
      setMsg(`Volunteer status updated to ${status}.`);
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Status update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const updateBackground = async (id: string, background_check_status: string) => {
    setErr("");
    setMsg("");
    setBusyId(id);
    try {
      await apiFetch(`/volunteers/${id}/background-check`, {
        method: "PATCH",
        body: JSON.stringify({ background_check_status, notes: "Updated in roster" })
      });
      setMsg(`Background check status updated to ${background_check_status.replace(/_/g, " ")}.`);
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to update background check.");
    } finally {
      setBusyId(null);
    }
  };

  const handleViewIdDoc = async (id: string) => {
    setErr("");
    try {
      const url = await fetchPrivateBlobUrl(`/volunteers/${id}/id-document`);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Unable to view ID document.");
    }
  };

  const handleConfirmRevokeQr = async () => {
    if (!confirmRevokeUser) return;
    setErr("");
    setMsg("");
    setRevoking(true);
    try {
      await apiFetch(`/qr/users/${confirmRevokeUser.id}/revoke`, { method: "POST" });
      setMsg(`Revoked QR code for ${confirmRevokeUser.full_name}.`);
      setConfirmRevokeUser(null);
      await load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to revoke QR code.");
    } finally {
      setRevoking(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load();
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={isAdmin ? "Volunteer Roster" : "Assigned Roster"}
          title={isAdmin ? "Volunteer Onboarding & Directory" : "Assigned Event Volunteers"}
          subtitle={
            isAdmin
              ? "Approve onboarding applications, verify background checks, and view private ID documents."
              : "Scoped strictly to volunteers enrolled or applied to your assigned events."
          }
        />

        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          <StatCard
            label="Loaded Volunteers"
            value={volunteers.length}
            hint="Matching active filter"
            icon={<Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
          />
          <StatCard
            label="Pending Onboarding"
            value={stats.pendingCount}
            hint="Awaiting status approval"
            icon={<Hourglass className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
          />
          <StatCard
            label="Cleared Background"
            value={stats.clearedCount}
            hint="Verified field clearance"
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
          />
        </div>

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSearchSubmit} className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="relative min-w-0 flex-1 basis-[200px]">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="Search volunteers"
                  value={q}
                  maxLength={120}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name, email, or city..."
                  className="pl-9"
                />
              </div>

              <div className="w-full min-w-0 sm:w-48">
                <Select
                  value={statusFilter}
                  items={STATUS_FILTER_OPTIONS}
                  onValueChange={(value) => {
                    if (value !== null) setStatusFilter(value);
                  }}
                >
                  <SelectTrigger aria-label="Filter volunteers by status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_FILTER_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button type="submit" loading={loading} className="shrink-0">
                Search
              </Button>
            </form>
          </CardContent>
        </Card>

        {msg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 [overflow-wrap:anywhere] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}
        {err && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 [overflow-wrap:anywhere] dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {err}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : volunteers.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No volunteers found"
            description="Try adjusting the status filter or search query."
          />
        ) : (
          <>
            {/* Mobile Volunteer Cards (<768px) */}
            <StaggerList className="space-y-3 md:hidden">
              {volunteers.map((v) => {
                const isRowBusy = busyId === v.id;
                return (
                  <StaggerItem key={v.id} className="min-w-0">
                    <Card>
                      <CardContent className="space-y-3 p-4 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                              {v.full_name}
                            </p>
                            <p className="truncate text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                              {v.email}
                            </p>
                          </div>
                          <StatusBadge value={v.status} />
                        </div>

                        <div className="space-y-1 text-slate-600 dark:text-slate-300">
                          <div className="font-medium">
                            {v.city} ({v.pincode})
                          </div>
                          <div className="break-words text-slate-500 dark:text-slate-400">
                            {v.skills.join(", ") || "No skills listed"}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Background Check
                          </span>
                          {isAdmin ? (
                            <Select
                              value={v.background_check_status}
                              items={BACKGROUND_OPTIONS}
                              onValueChange={(value) => {
                                if (value !== null) updateBackground(v.id, value);
                              }}
                            >
                              <SelectTrigger aria-label={`Background check status for ${v.full_name}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {BACKGROUND_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <div>
                              <StatusBadge value={v.background_check_status} />
                            </div>
                          )}
                        </div>

                        {isAdmin && (
                          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                            {v.status !== "approved" && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isRowBusy}
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                                onClick={() => updateStatus(v.id, "approved")}
                              >
                                Approve
                              </Button>
                            )}
                            {v.status === "pending" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={isRowBusy}
                                onClick={() => updateStatus(v.id, "rejected")}
                              >
                                Reject
                              </Button>
                            )}
                            {v.status === "approved" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isRowBusy}
                                className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                onClick={() => updateStatus(v.id, "suspended")}
                              >
                                Suspend
                              </Button>
                            )}
                            {v.has_id_document && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleViewIdDoc(v.id)}
                              >
                                <FileText className="h-3 w-3" />
                                ID Doc
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => downloadAuthenticatedFile(`/reports/admin/volunteers/${v.id}.pdf`, `profile-${v.id}.pdf`)}
                            >
                              Profile PDF
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                              onClick={() => setConfirmRevokeUser(v)}
                            >
                              Revoke QR
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </StaggerItem>
                );
              })}
            </StaggerList>

            {/* Desktop Volunteer Directory Table (>=768px) */}
            <Card className="hidden overflow-hidden md:block">
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <tr>
                      <th className="p-3.5 font-semibold">Volunteer</th>
                      <th className="p-3.5 font-semibold">Location &amp; Skills</th>
                      <th className="p-3.5 font-semibold">Account Status</th>
                      <th className="p-3.5 font-semibold">Background Check</th>
                      {isAdmin && <th className="p-3.5 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {volunteers.map((v) => {
                      const isRowBusy = busyId === v.id;
                      return (
                        <tr key={v.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                          <td className="max-w-[220px] p-3.5 align-top">
                            <div title={v.full_name} className="truncate font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">
                              {v.full_name}
                            </div>
                            <div title={v.email} className="truncate text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                              {v.email}
                            </div>
                          </td>
                          <td className="max-w-[220px] p-3.5 align-top">
                            <div title={`${v.city} (${v.pincode})`} className="truncate font-medium [overflow-wrap:anywhere]">
                              {v.city} ({v.pincode})
                            </div>
                            <div title={v.skills.join(", ") || "—"} className="mt-0.5 truncate text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                              {v.skills.join(", ") || "—"}
                            </div>
                          </td>
                          <td className="p-3.5 align-top">
                            <StatusBadge value={v.status} />
                          </td>
                          <td className="w-44 p-3.5 align-top">
                            {isAdmin ? (
                              <Select
                                value={v.background_check_status}
                                items={BACKGROUND_OPTIONS}
                                onValueChange={(value) => {
                                  if (value !== null) updateBackground(v.id, value);
                                }}
                              >
                                <SelectTrigger aria-label={`Background check status for ${v.full_name}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {BACKGROUND_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <StatusBadge value={v.background_check_status} />
                            )}
                          </td>
                          {isAdmin && (
                            <td className="p-3.5 align-top">
                              <div className="flex flex-wrap gap-1.5">
                                {v.status !== "approved" && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isRowBusy}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                    onClick={() => updateStatus(v.id, "approved")}
                                  >
                                    Approve
                                  </Button>
                                )}
                                {v.status === "pending" && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    disabled={isRowBusy}
                                    onClick={() => updateStatus(v.id, "rejected")}
                                  >
                                    Reject
                                  </Button>
                                )}
                                {v.status === "approved" && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isRowBusy}
                                    className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                    onClick={() => updateStatus(v.id, "suspended")}
                                  >
                                    Suspend
                                  </Button>
                                )}
                                {v.has_id_document && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleViewIdDoc(v.id)}
                                  >
                                    <FileText className="h-3 w-3" />
                                    ID Doc
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => downloadAuthenticatedFile(`/reports/admin/volunteers/${v.id}.pdf`, `profile-${v.id}.pdf`)}
                                >
                                  Profile PDF
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                                  onClick={() => setConfirmRevokeUser(v)}
                                >
                                  Revoke QR
                                </Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        <ConfirmDialog
          open={Boolean(confirmRevokeUser)}
          title="Revoke volunteer QR badge?"
          description={
            confirmRevokeUser
              ? `This immediately invalidates ${confirmRevokeUser.full_name}'s existing digital QR card until a replacement is issued.`
              : ""
          }
          confirmLabel="Revoke QR"
          destructive
          loading={revoking}
          onConfirm={handleConfirmRevokeQr}
          onCancel={() => setConfirmRevokeUser(null)}
        />
      </div>
    </PageTransition>
  );
}
