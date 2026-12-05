import { useEffect, useState } from "react";
import { FileText, Search } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile, fetchPrivateBlobUrl } from "../../api/client";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { User } from "../../types";

export function AdminVolunteersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [volunteers, setVolunteers] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (q.trim()) params.set("q", q.trim());
    try {
      const res = await apiFetch<{ items: User[] }>(`/volunteers?${params.toString()}`);
      setVolunteers(res.items);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Failed to load volunteers.");
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const updateStatus = async (id: string, status: string) => {
    setErr("");
    setMsg("");
    try {
      await apiFetch(`/volunteers/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason: `Updated to ${status} by Admin` })
      });
      setMsg(`Volunteer status updated to ${status}.`);
      load();
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Status update failed.");
    }
  };

  const updateBackground = async (id: string, background_check_status: string) => {
    await apiFetch(`/volunteers/${id}/background-check`, {
      method: "PATCH",
      body: JSON.stringify({ background_check_status, notes: "Updated in roster" })
    });
    load();
  };

  const handleViewIdDoc = async (id: string) => {
    try {
      const url = await fetchPrivateBlobUrl(`/volunteers/${id}/id-document`);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Unable to view ID document.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">
          {isAdmin ? "Volunteer Onboarding & Directory" : "Assigned Event Volunteers"}
        </h1>
        <p className="text-xs text-slate-500">
          {isAdmin
            ? "Approve onboarding applications, verify background checks, and view private ID documents."
            : "Scoped strictly to volunteers enrolled or applied to your assigned events."}
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name, email, or city..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
        <button onClick={load} className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white">
          Search
        </button>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">{err}</div>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950">
            <tr>
              <th className="p-3">Volunteer</th>
              <th className="p-3">Location & Skills</th>
              <th className="p-3">Account Status</th>
              <th className="p-3">Background Check</th>
              {isAdmin && <th className="p-3">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {volunteers.map((v) => (
              <tr key={v.id}>
                <td className="p-3">
                  <div className="font-semibold">{v.full_name}</div>
                  <div className="text-slate-500">{v.email}</div>
                </td>
                <td className="p-3">
                  <div>
                    {v.city} ({v.pincode})
                  </div>
                  <div className="mt-0.5 text-slate-500">{v.skills.join(", ") || "—"}</div>
                </td>
                <td className="p-3">
                  <StatusBadge value={v.status} />
                </td>
                <td className="p-3">
                  {isAdmin ? (
                    <select
                      value={v.background_check_status}
                      onChange={(e) => updateBackground(v.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="not_required">Not Required</option>
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="cleared">Cleared</option>
                      <option value="flagged">Flagged</option>
                    </select>
                  ) : (
                    <StatusBadge value={v.background_check_status} />
                  )}
                </td>
                {isAdmin && (
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {v.status !== "approved" && (
                        <button
                          onClick={() => updateStatus(v.id, "approved")}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                      )}
                      {v.status === "pending" && (
                        <button
                          onClick={() => updateStatus(v.id, "rejected")}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700"
                        >
                          Reject
                        </button>
                      )}
                      {v.status === "approved" && (
                        <button
                          onClick={() => updateStatus(v.id, "suspended")}
                          className="rounded-lg border border-rose-300 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          Suspend
                        </button>
                      )}
                      {v.has_id_document && (
                        <button
                          onClick={() => handleViewIdDoc(v.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <FileText className="h-3 w-3" /> ID Doc
                        </button>
                      )}
                      <button
                        onClick={() => downloadAuthenticatedFile(`/reports/admin/volunteers/${v.id}.pdf`, `profile-${v.id}.pdf`)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Profile PDF
                      </button>
                      <button
                        onClick={async () => {
                          await apiFetch(`/qr/users/${v.id}/revoke`, { method: "POST" });
                          setMsg(`Revoked QR code for ${v.full_name}.`);
                          load();
                        }}
                        className="rounded-lg border border-amber-300 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                      >
                        Revoke QR
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
