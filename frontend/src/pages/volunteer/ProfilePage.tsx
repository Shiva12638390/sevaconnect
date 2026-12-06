import React, { useEffect, useState } from "react";
import { FileCheck2, KeyRound, ShieldCheck, Upload } from "lucide-react";
import { apiFetch, ApiError, fetchPrivateBlobUrl } from "../../api/client";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { validateProfileForm, validateQrPin } from "../../lib/validation";

export function ProfilePage() {
  const { user, refreshUser } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [city, setCity] = useState(user?.city || "");
  const [pincode, setPincode] = useState(user?.pincode || "");
  const [address, setAddress] = useState(user?.address || "");
  const [skillsText, setSkillsText] = useState((user?.skills || []).join(", "));
  const [langsText, setLangsText] = useState((user?.languages || []).join(", "));
  const [alertRadius, setAlertRadius] = useState(user?.alert_radius_km || 25);
  const [nearbyAlerts, setNearbyAlerts] = useState(user?.notification_prefs?.nearby_alerts ?? true);
  const [emName, setEmName] = useState(user?.emergency_contact?.name || "");
  const [emRel, setEmRel] = useState(user?.emergency_contact?.relation || "");
  const [emPhone, setEmPhone] = useState(user?.emergency_contact?.phone || "");

  const [pin, setPin] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string>("");
  const [idDocPreviewUrl, setIdDocPreviewUrl] = useState<string>("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (user?.has_avatar) {
      fetchPrivateBlobUrl(`/volunteers/${user.id}/avatar`).then(setAvatarPreview).catch(() => {});
    }
  }, [user?.id, user?.has_avatar]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const skills = skillsText.split(",").map((s) => s.trim()).filter(Boolean);
    const languages = langsText.split(",").map((l) => l.trim()).filter(Boolean);
    const check = validateProfileForm({
      fullName,
      phone,
      city,
      pincode,
      address,
      skills,
      languages,
      alertRadiusKm: Number(alertRadius),
      emergencyPhone: emPhone
    });
    if (!check.valid) {
      setErr(check.firstError);
      return;
    }
    try {
      await apiFetch("/volunteers/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          address: address.trim(),
          skills,
          languages,
          alert_radius_km: Number(alertRadius),
          notification_prefs: {
            email: user?.notification_prefs?.email ?? true,
            sms: user?.notification_prefs?.sms ?? false,
            push: user?.notification_prefs?.push ?? true,
            nearby_alerts: nearbyAlerts
          },
          emergency_contact: {
            name: emName.trim(),
            relation: emRel.trim(),
            phone: emPhone.trim()
          }
        })
      });
      await refreshUser();
      setMsg("Profile saved successfully.");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Update failed.");
    }
  };

  const handleUpload = async (endpoint: string, file: File | undefined) => {
    if (!file) return;
    setMsg("");
    setErr("");
    const fd = new FormData();
    fd.append("file", file);
    try {
      await apiFetch(endpoint, { method: "POST", body: fd });
      await refreshUser();
      setMsg("File uploaded securely to private storage.");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Upload rejected.");
    }
  };

  const handlePreviewIdDoc = async () => {
    if (!user) return;
    try {
      const url = await fetchPrivateBlobUrl(`/volunteers/${user.id}/id-document`);
      setIdDocPreviewUrl(url);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Could not open ID document.");
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const pinErr = validateQrPin(pin);
    if (pinErr) {
      setErr(pinErr);
      return;
    }
    try {
      await apiFetch("/volunteers/me/qr-pin", {
        method: "PUT",
        body: JSON.stringify({
          pin: pin.trim(),
          current_password: currentPassword || undefined,
          current_pin: currentPin || undefined
        })
      });
      setPin("");
      setCurrentPassword("");
      setCurrentPin("");
      await refreshUser();
      setMsg("QR Login PIN updated (>=6 digits, Argon2id hashed).");
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Could not update QR PIN.");
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {avatarPreview ? (
            <img src={avatarPreview} alt={user?.full_name} className="h-16 w-16 shrink-0 rounded-full border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xl font-bold text-white">
              {user?.full_name?.slice(0, 1) || "V"}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 title={user?.full_name || ""} className="truncate text-xl font-bold [overflow-wrap:anywhere]">
              {user?.full_name}
            </h1>
            <div title={user?.email || ""} className="truncate text-xs text-slate-500 [overflow-wrap:anywhere]">
              {user?.email}
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              <StatusBadge value={user?.status || "pending"} />
              <StatusBadge value={user?.background_check_status || "pending"} />
            </div>
          </div>
        </div>

        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
          <Upload className="h-3.5 w-3.5" />
          Upload Avatar
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => handleUpload("/volunteers/me/avatar", e.target.files?.[0])}
          />
        </label>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{err}</div>}

      <form onSubmit={handleSaveProfile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-bold">Profile, Skills & Alert Preferences</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Pincode</label>
            <input value={pincode} onChange={(e) => setPincode(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Skills (comma-separated)</label>
            <input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Languages (comma-separated)</label>
            <input value={langsText} onChange={(e) => setLangsText(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Nearby Alert Radius (km)</label>
            <select value={alertRadius} onChange={(e) => setAlertRadius(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value={5}>5 km</option>
              <option value={10}>10 km</option>
              <option value={25}>25 km</option>
              <option value={50}>50 km</option>
            </select>
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input type="checkbox" checked={nearbyAlerts} onChange={(e) => setNearbyAlerts(e.target.checked)} />
            <span className="text-xs font-medium">Notify me when new events open inside my radius</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Emergency Contact</label>
            <input value={emName} onChange={(e) => setEmName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Relation</label>
            <input value={emRel} onChange={(e) => setEmRel(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Emergency Phone</label>
            <input value={emPhone} onChange={(e) => setEmPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
        </div>

        <button type="submit" className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800">
          Save Profile
        </button>
      </form>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Private ID Document */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Private ID Verification Document
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Stored in private server storage (JPG/PNG/WebP/PDF, max 5 MB). Accessible only by you and NGO Admins.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">
              <Upload className="h-3.5 w-3.5" />
              {user?.has_id_document ? "Replace ID Document" : "Upload ID Document"}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={(e) => handleUpload("/volunteers/me/id-document", e.target.files?.[0])}
              />
            </label>
            {user?.has_id_document && (
              <button
                type="button"
                onClick={handlePreviewIdDoc}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                View Uploaded ID ({user.id_document_meta?.original_name})
              </button>
            )}
          </div>
          {idDocPreviewUrl && <span className="sr-only">{idDocPreviewUrl}</span>}
        </div>

        {/* >=6 Digit QR Login PIN */}
        <form onSubmit={handleSetPin} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <KeyRound className="h-4 w-4 text-teal-600" />
            QR Login Security PIN
          </h2>
          <p className="text-xs text-slate-500">
            Status: <strong>{user?.has_qr_pin ? "Configured" : "Not configured"}</strong>. Minimum 6 digits (Argon2id hashed).
          </p>
          {user?.has_qr_pin ? (
            <input
              type="password"
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              placeholder="Current QR PIN"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          ) : (
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Account Password"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          )}
          <input
            type="password"
            required
            pattern="\d{6,12}"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="New 6+ digit numeric PIN"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <button type="submit" className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">
            Save QR PIN
          </button>
        </form>
      </div>
    </div>
  );
}
