import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { FileText, Hourglass, Search, ShieldCheck, UserPlus, Users } from "lucide-react";
import { z } from "zod";
import { apiFetch, ApiError, downloadAuthenticatedFile, fetchPrivateBlobUrl } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { ConfirmDialog } from "../../components/shared/ConfirmDialog";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { CardContent } from "../../components/ui/card";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  sanitizeText,
  validateCity,
  validateEmail,
  validateFullName,
  VALIDATION_LIMITS,
  zodToValidationResult
} from "../../lib/schemas";
import { User } from "../../types";

const coordinatorProvisionSchema = z.object({
  email: z.string().superRefine((v, ctx) => {
    const err = validateEmail(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  }),
  fullName: z.string().superRefine((v, ctx) => {
    const err = validateFullName(v, { allowEmpty: true });
    if (err) ctx.addIssue({ code: "custom", message: err });
  }),
  city: z.string().superRefine((v, ctx) => {
    const err = validateCity(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  })
});

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" }
];

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "All Roles" },
  { value: "volunteer", label: "Volunteers" },
  { value: "coordinator", label: "Coordinators" },
  { value: "admin", label: "Admins" }
];

const ROLE_OPTIONS = [
  { value: "volunteer", label: "Volunteer" },
  { value: "coordinator", label: "Coordinator" },
  { value: "admin", label: "Admin" }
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
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const coordEmailId = useId();
  const coordNameId = useId();
  const coordCityId = useId();

  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState(isAdmin ? "all" : "volunteer");
  const [q, setQ] = useState("");
  const [coordEmail, setCoordEmail] = useState("");
  const [coordName, setCoordName] = useState("");
  const [coordCity, setCoordCity] = useState("");
  const [coordTouched, setCoordTouched] = useState<Record<string, boolean>>({});
  const [coordSubmitAttempted, setCoordSubmitAttempted] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRevokeUser, setConfirmRevokeUser] = useState<User | null>(null);
  const [revoking, setRevoking] = useState(false);

  const coordValidation = useMemo(
    () =>
      zodToValidationResult(coordinatorProvisionSchema, {
        email: coordEmail,
        fullName: coordName,
        city: coordCity
      }),
    [coordEmail, coordName, coordCity]
  );

  const load = useCallback(
    async (overrides?: { status?: string; role?: string; q?: string }) => {
      setLoading(true);
      const activeStatus = overrides?.status ?? statusFilter;
      const activeRole = overrides?.role ?? roleFilter;
      const activeQ = overrides?.q ?? q;
      const params = new URLSearchParams();
      if (isAdmin && activeRole) params.set("role", activeRole);
      if (activeStatus && activeStatus !== "all") params.set("status", activeStatus);
      if (activeQ.trim()) params.set("q", activeQ.trim());
      try {
        const res = await apiFetch<{ items: User[] }>(`/volunteers?${params.toString()}`);
        setVolunteers(res.items);
      } catch (error) {
        toast({
          message: error instanceof ApiError ? error.message : "Failed to load volunteers.",
          tone: "error"
        });
      } finally {
        setLoading(false);
      }
    },
    [isAdmin, q, roleFilter, statusFilter, toast]
  );

  useEffect(() => {
    load();
  }, [statusFilter, roleFilter]);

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
    setBusyId(id);
    try {
      await apiFetch(`/volunteers/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason: `Updated to ${status} by Admin` })
      });
      toast({ message: `Volunteer status updated to ${status}.`, tone: "success" });
      await load();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Status update failed.",
        tone: "error"
      });
    } finally {
      setBusyId(null);
    }
  };

  const updateBackground = async (id: string, background_check_status: string) => {
    setBusyId(id);
    try {
      await apiFetch(`/volunteers/${id}/background-check`, {
        method: "PATCH",
        body: JSON.stringify({ background_check_status, notes: "Updated in roster" })
      });
      toast({
        message: `Background check status updated to ${background_check_status.replace(/_/g, " ")}.`,
        tone: "success"
      });
      await load();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to update background check.",
        tone: "error"
      });
    } finally {
      setBusyId(null);
    }
  };

  const updateRole = async (id: string, role: string, fullName: string) => {
    setBusyId(id);
    try {
      await apiFetch(`/volunteers/${id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role })
      });
      toast({ message: `Updated ${fullName}'s role to ${role}.`, tone: "success" });
      await load();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Role update failed.",
        tone: "error"
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleProvisionCoordinator = async (e: React.FormEvent) => {
    e.preventDefault();
    setCoordSubmitAttempted(true);
    if (!coordValidation.valid) {
      toast({ message: coordValidation.firstError || "Invalid coordinator input.", tone: "error" });
      return;
    }

    const cleanName = sanitizeText(coordName);
    const cleanCity = sanitizeText(coordCity);

    setProvisioning(true);
    try {
      const res = await apiFetch<{ action: "created" | "updated"; user: User }>("/volunteers/coordinators", {
        method: "POST",
        body: JSON.stringify({
          email: coordEmail.trim(),
          full_name: cleanName,
          city: cleanCity
        })
      });
      setCoordEmail("");
      setCoordName("");
      setCoordCity("");
      setCoordTouched({});
      setCoordSubmitAttempted(false);
      const nextRole = roleFilter === "volunteer" || roleFilter === "admin" ? "coordinator" : roleFilter;
      if (nextRole !== roleFilter) {
        setRoleFilter(nextRole);
      }
      await load({ role: nextRole });
      toast({
        message:
          res.action === "created"
            ? `Added ${res.user.email} as an approved Coordinator — they can now sign in with Google.`
            : `Promoted ${res.user.email} to approved Coordinator.`,
        tone: "success"
      });
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to add coordinator.",
        tone: "error"
      });
    } finally {
      setProvisioning(false);
    }
  };

  const handleViewIdDoc = async (id: string) => {
    try {
      const url = await fetchPrivateBlobUrl(`/volunteers/${id}/id-document`);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Unable to view ID document.",
        tone: "error"
      });
    }
  };

  const handleDownloadProfilePdf = async (v: User) => {
    try {
      await downloadAuthenticatedFile(`/reports/admin/volunteers/${v.id}.pdf`, `profile-${v.id}.pdf`);
      toast({ message: `Downloaded profile PDF for ${v.full_name}.`, tone: "success" });
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to download profile PDF.",
        tone: "error"
      });
    }
  };

  const handleConfirmRevokeQr = async () => {
    if (!confirmRevokeUser) return;
    setRevoking(true);
    try {
      await apiFetch(`/qr/users/${confirmRevokeUser.id}/revoke`, { method: "POST" });
      toast({ message: `Revoked QR code for ${confirmRevokeUser.full_name}.`, tone: "success" });
      setConfirmRevokeUser(null);
      await load();
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to revoke QR code.",
        tone: "error"
      });
    } finally {
      setRevoking(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load();
  };

  const showCoordError = (key: string) =>
    (coordSubmitAttempted || coordTouched[key]) ? coordValidation.errors[key] : undefined;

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
            label={isAdmin ? "Loaded Accounts" : "Loaded Volunteers"}
            value={volunteers.length}
            hint="Matching active filter"
            icon={<Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
            tone="teal"
            className="glass-card h-full"
          />
          <StatCard
            label="Pending Onboarding"
            value={stats.pendingCount}
            hint="Awaiting status approval"
            icon={<Hourglass className="h-4 w-4 text-ember-500" />}
            tone="ember"
            delay={0.05}
            className="glass-card h-full"
          />
          <StatCard
            label="Cleared Background"
            value={stats.clearedCount}
            hint="Verified field clearance"
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            tone="emerald"
            delay={0.1}
            className="glass-card h-full"
          />
        </div>

        {isAdmin && (
          <section className="glass-card">
            <CardContent className="space-y-4 p-4 sm:p-6">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Add Coordinator by Email (Google Sign-In)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Pre-approve an email as a Coordinator so they can sign straight in via Continue with Google without a password, or promote an existing member.
                  </p>
                </div>
              </div>

              <form onSubmit={handleProvisionCoordinator} noValidate className="grid min-w-0 gap-3 sm:grid-cols-12 sm:items-start">
                <div className="min-w-0 sm:col-span-5">
                  <Label htmlFor={coordEmailId} requiredMark>
                    Google Email Address
                  </Label>
                  <Input
                    id={coordEmailId}
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    error={Boolean(showCoordError("email"))}
                    value={coordEmail}
                    onChange={(e) => setCoordEmail(e.target.value)}
                    onBlur={() => setCoordTouched((p) => ({ ...p, email: true }))}
                    placeholder="coordinator@gmail.com"
                  />
                  {showCoordError("email") && (
                    <p className="mt-1 text-[11px] font-medium text-destructive">
                      {showCoordError("email")}
                    </p>
                  )}
                </div>
                <div className="min-w-0 sm:col-span-3">
                  <FieldLabelWithCounter
                    htmlFor={coordNameId}
                    label="Full Name (Optional)"
                    current={sanitizeText(coordName).length}
                    max={VALIDATION_LIMITS.fullNameMax}
                  />
                  <Input
                    id={coordNameId}
                    maxLength={VALIDATION_LIMITS.fullNameMax}
                    error={Boolean(showCoordError("fullName"))}
                    value={coordName}
                    onChange={(e) => setCoordName(e.target.value)}
                    onBlur={() => setCoordTouched((p) => ({ ...p, fullName: true }))}
                    placeholder="Full name"
                  />
                  {showCoordError("fullName") && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {showCoordError("fullName")}
                    </p>
                  )}
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <FieldLabelWithCounter
                    htmlFor={coordCityId}
                    label="City (Optional)"
                    current={sanitizeText(coordCity).length}
                    max={VALIDATION_LIMITS.cityMax}
                  />
                  <Input
                    id={coordCityId}
                    maxLength={VALIDATION_LIMITS.cityMax}
                    error={Boolean(showCoordError("city"))}
                    value={coordCity}
                    onChange={(e) => setCoordCity(e.target.value)}
                    onBlur={() => setCoordTouched((p) => ({ ...p, city: true }))}
                    placeholder="Bengaluru"
                  />
                  {showCoordError("city") && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {showCoordError("city")}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2 sm:pt-[22px]">
                  <Button
                    type="submit"
                    loading={provisioning}
                    disabled={!coordValidation.valid || provisioning}
                    className="w-full"
                  >
                    Add Coordinator
                  </Button>
                </div>
              </form>
            </CardContent>
          </section>
        )}

        <section className="glass-card">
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

              {isAdmin && (
                <div className="w-full min-w-0 sm:w-44">
                  <Select
                    value={roleFilter}
                    items={ROLE_FILTER_OPTIONS}
                    onValueChange={(value) => {
                      if (value !== null) setRoleFilter(value);
                    }}
                  >
                    <SelectTrigger aria-label="Filter users by role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_FILTER_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="w-full min-w-0 sm:w-44">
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
        </section>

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
                const skillsText = v.skills.join(", ") || "No skills listed";
                return (
                  <StaggerItem key={v.id} className="min-w-0">
                    <div className="glass-card space-y-3 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p title={v.full_name} className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {v.full_name}
                          </p>
                          <p title={v.email} className="truncate text-slate-500 dark:text-slate-400">
                            {v.email}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={v.role} />
                          <StatusBadge value={v.status} />
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Role
                          </span>
                          <Select
                            value={v.role}
                            items={ROLE_OPTIONS}
                            disabled={isRowBusy || v.id === user?.id}
                            onValueChange={(value) => {
                              if (value !== null) updateRole(v.id, value, v.full_name);
                            }}
                          >
                            <SelectTrigger aria-label={`Role for ${v.full_name}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ROLE_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div className="space-y-1 text-slate-600 dark:text-slate-300">
                        <div title={`${v.city} (${v.pincode})`} className="truncate font-medium">
                          {v.city} ({v.pincode})
                        </div>
                        <div title={skillsText} className="truncate text-slate-500 dark:text-slate-400">
                          {skillsText}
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
                              className="bg-emerald-700 text-white hover:bg-emerald-800"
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
                            onClick={() => handleDownloadProfilePdf(v)}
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
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerList>

            {/* Desktop Volunteer Directory Table (>=768px) */}
            <section className="glass-card hidden overflow-hidden md:block">
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
                    <tr>
                      <th className="p-4 font-semibold">Volunteer</th>
                      <th className="p-4 font-semibold">Location &amp; Skills</th>
                      {isAdmin && <th className="p-4 font-semibold">Role</th>}
                      <th className="p-4 font-semibold">Account Status</th>
                      <th className="p-4 font-semibold">Background Check</th>
                      {isAdmin && <th className="p-4 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {volunteers.map((v) => {
                      const isRowBusy = busyId === v.id;
                      const skillsText = v.skills.join(", ") || "—";
                      return (
                        <tr key={v.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                          <td className="max-w-[220px] p-4 align-top">
                            <div title={v.full_name} className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {v.full_name}
                            </div>
                            <div title={v.email} className="truncate text-slate-500 dark:text-slate-400">
                              {v.email}
                            </div>
                          </td>
                          <td className="max-w-[220px] p-4 align-top">
                            <div title={`${v.city} (${v.pincode})`} className="truncate font-medium">
                              {v.city} ({v.pincode})
                            </div>
                            <div title={skillsText} className="mt-0.5 truncate text-slate-500 dark:text-slate-400">
                              {skillsText}
                            </div>
                          </td>
                          {isAdmin && (
                            <td className="w-40 p-4 align-top">
                              <Select
                                value={v.role}
                                items={ROLE_OPTIONS}
                                disabled={isRowBusy || v.id === user?.id}
                                onValueChange={(value) => {
                                  if (value !== null) updateRole(v.id, value, v.full_name);
                                }}
                              >
                                <SelectTrigger aria-label={`Role for ${v.full_name}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {ROLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                          )}
                          <td className="p-4 align-top">
                            <StatusBadge value={v.status} />
                          </td>
                          <td className="w-44 p-4 align-top">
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
                            <td className="p-4 align-top">
                              <div className="flex flex-wrap gap-1.5">
                                {v.status !== "approved" && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isRowBusy}
                                    className="bg-emerald-700 text-white hover:bg-emerald-800"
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
                                  onClick={() => handleDownloadProfilePdf(v)}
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
            </section>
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
