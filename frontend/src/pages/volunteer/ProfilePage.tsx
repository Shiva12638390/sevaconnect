import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, FileCheck2, KeyRound, ShieldAlert, ShieldCheck, Trash2, Upload } from "lucide-react";
import { apiFetch, ApiError, clearStoredTokens, fetchPrivateBlobUrl } from "../../api/client";
import { BlinkitLocationPicker } from "../../components/map/LocationPickerMap";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { ConfirmDialog } from "../../components/shared/ConfirmDialog";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { clearOfflineQr } from "../../lib/offlineDb";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { ChipInput } from "../../components/ui/ChipInput";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "../../components/ui/select";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianNumber } from "../../lib/formatters";
import {
  DEFAULT_MAX_UPLOAD_BYTES,
  EMERGENCY_RELATIONS,
  LANGUAGE_OPTIONS,
  parseAndValidateTagList,
  profileSchema,
  sanitizeText,
  SUGGESTED_SKILLS,
  VALIDATION_LIMITS,
  validateAddress,
  validateEmergencyName,
  validateEmergencyRelation,
  validateFullName,
  validatePhone,
  validateQrPin,
  validateUploadFile,
  zodToValidationResult
} from "../../lib/schemas";
import { formatStructuredAddressLine, type StructuredAddress } from "../../lib/locationSearch";

const SKILL_SUGGESTIONS = SUGGESTED_SKILLS.map((s) => ({
  value: s,
  label: s.replace(/_/g, " ")
}));

const RELATION_OPTIONS = [
  { value: "", label: "Select relation" },
  ...EMERGENCY_RELATIONS.map((rel) => ({ value: rel, label: rel }))
];

const RADIUS_ITEMS = [
  { value: "5", label: "5 km" },
  { value: "10", label: "10 km" },
  { value: "25", label: "25 km" },
  { value: "50", label: "50 km" }
];

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const fullNameId = useId();
  const phoneId = useId();
  const addressId = useId();
  const skillsId = useId();
  const langsId = useId();
  const emNameId = useId();
  const emRelId = useId();
  const emPhoneId = useId();
  const currentSecretId = useId();
  const newPinId = useId();
  const deleteConfirmId = useId();
  const deletePasswordId = useId();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [city, setCity] = useState(user?.city || "");
  const [pincode, setPincode] = useState(user?.pincode || "");
  const [houseBuilding, setHouseBuilding] = useState(user?.house_building || "");
  const [street, setStreet] = useState(user?.street || "");
  const [area, setArea] = useState(user?.area || "");
  const [landmark, setLandmark] = useState(user?.landmark || "");
  const [stateName, setStateName] = useState(user?.state || "");
  const [lat, setLat] = useState<number>(typeof user?.lat === "number" ? user.lat : 28.6139);
  const [lng, setLng] = useState<number>(typeof user?.lng === "number" ? user.lng : 77.209);
  const [address, setAddress] = useState(user?.address || "");
  const [skills, setSkills] = useState<string[]>(user?.skills || []);
  const [languages, setLanguages] = useState<string[]>(user?.languages || ["en"]);
  const [alertRadius, setAlertRadius] = useState(String(user?.alert_radius_km || 25));
  const [nearbyAlerts, setNearbyAlerts] = useState(user?.notification_prefs?.nearby_alerts ?? true);
  const [emName, setEmName] = useState(user?.emergency_contact?.name || "");
  const [emRel, setEmRel] = useState(user?.emergency_contact?.relation || "");
  const [emPhone, setEmPhone] = useState(user?.emergency_contact?.phone || "");

  const [pin, setPin] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [showCurrentSecret, setShowCurrentSecret] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);

  const [avatarPreview, setAvatarPreview] = useState<string>("");
  const [idDocPreviewUrl, setIdDocPreviewUrl] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pinError, setPinError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name || "");
    setPhone(user.phone || "");
    setCity(user.city || "");
    setPincode(user.pincode || "");
    setHouseBuilding(user.house_building || "");
    setStreet(user.street || "");
    setArea(user.area || "");
    setLandmark(user.landmark || "");
    setStateName(user.state || "");
    if (typeof user.lat === "number") setLat(user.lat);
    if (typeof user.lng === "number") setLng(user.lng);
    setAddress(user.address || "");
    setSkills(user.skills || []);
    setLanguages(user.languages || ["en"]);
    setAlertRadius(String(user.alert_radius_km || 25));
    setNearbyAlerts(user.notification_prefs?.nearby_alerts ?? true);
    setEmName(user.emergency_contact?.name || "");
    setEmRel(user.emergency_contact?.relation || "");
    setEmPhone(user.emergency_contact?.phone || "");
  }, [user?.id]);

  useEffect(() => {
    if (user?.has_avatar) {
      fetchPrivateBlobUrl(`/volunteers/${user.id}/avatar`).then(setAvatarPreview).catch(() => {});
    }
  }, [user?.id, user?.has_avatar]);

  const profileCheck = zodToValidationResult(profileSchema, {
    fullName,
    phone,
    city,
    pincode,
    address,
    house_building: houseBuilding,
    street,
    area,
    landmark,
    state: stateName,
    skills,
    languages,
    alertRadiusKm: Number(alertRadius),
    emergencyName: emName,
    emergencyRelation: emRel,
    emergencyPhone: emPhone
  });

  const pinValidationError = pin ? validateQrPin(pin) : "QR PIN must be 6 to 12 numeric digits.";

  const setFieldError = (key: string, message: string | null) => {
    setFieldErrors((prev) => {
      if (!message) {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: message };
    });
  };

  const handleStructuredAddressChange = (addr: StructuredAddress) => {
    setHouseBuilding(addr.house_building);
    setStreet(addr.street);
    setArea(addr.area);
    setLandmark(addr.landmark);
    setCity(addr.city);
    setStateName(addr.state);
    setPincode(addr.pincode);
    setLat(addr.lat);
    setLng(addr.lng);
    const composed = formatStructuredAddressLine(addr);
    if (composed) {
      setAddress(composed);
      if (fieldErrors.address) setFieldError("address", validateAddress(composed));
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.city;
      delete next.pincode;
      return next;
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setFieldErrors(profileCheck.errors);
    if (!profileCheck.valid) {
      setErr(profileCheck.firstError);
      toast({ message: profileCheck.firstError, tone: "error" });
      return;
    }

    const resolvedAddress =
      sanitizeText(address) ||
      formatStructuredAddressLine({
        house_building: houseBuilding,
        street,
        area,
        landmark,
        city,
        state: stateName,
        pincode
      });

    setSavingProfile(true);
    try {
      await apiFetch("/volunteers/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: sanitizeText(fullName),
          phone: phone.trim(),
          city: sanitizeText(city),
          pincode: pincode.trim(),
          address: resolvedAddress,
          house_building: sanitizeText(houseBuilding),
          street: sanitizeText(street),
          area: sanitizeText(area),
          landmark: sanitizeText(landmark),
          state: sanitizeText(stateName),
          lat,
          lng,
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
            name: sanitizeText(emName),
            relation: sanitizeText(emRel),
            phone: emPhone.trim()
          }
        })
      });
      await refreshUser();
      setMsg("Profile saved successfully.");
      toast({ message: "Profile and location saved.", tone: "success" });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Update failed.";
      setErr(message);
      toast({ message, tone: "error" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpload = async (endpoint: string, file: File | undefined, kind: "avatar" | "document") => {
    if (!file) return;
    setMsg("");
    setErr("");
    const fileErr =
      kind === "avatar"
        ? validateUploadFile(file, {
            label: "Avatar image",
            maxBytes: DEFAULT_MAX_UPLOAD_BYTES,
            allowedTypes: ["image/jpeg", "image/png", "image/webp"],
            allowedExtensions: [".jpg", ".jpeg", ".png", ".webp"]
          })
        : validateUploadFile(file, {
            label: "ID document",
            maxBytes: DEFAULT_MAX_UPLOAD_BYTES
          });
    if (fileErr) {
      setErr(fileErr);
      toast({ message: fileErr, tone: "error" });
      return;
    }

    const fd = new FormData();
    fd.append("file", file);
    try {
      await apiFetch(endpoint, { method: "POST", body: fd });
      await refreshUser();
      const okMsg = kind === "avatar" ? "Avatar updated." : "ID document uploaded securely to private storage.";
      setMsg(okMsg);
      toast({ message: okMsg, tone: "success" });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Upload rejected.";
      setErr(message);
      toast({ message, tone: "error" });
    }
  };

  const handlePreviewIdDoc = async () => {
    if (!user) return;
    try {
      const url = await fetchPrivateBlobUrl(`/volunteers/${user.id}/id-document`);
      setIdDocPreviewUrl(url);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Could not open ID document.";
      setErr(message);
      toast({ message, tone: "error" });
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setPinError("");
    const errText = validateQrPin(pin);
    if (errText) {
      setPinError(errText);
      setErr(errText);
      toast({ message: errText, tone: "error" });
      return;
    }

    setSavingPin(true);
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
      const okMsg = "QR Login PIN updated (6–12 digits, Argon2id hashed).";
      setMsg(okMsg);
      toast({ message: okMsg, tone: "success" });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Could not update QR PIN.";
      setErr(message);
      toast({ message, tone: "error" });
    } finally {
      setSavingPin(false);
    }
  };

  const handleDeleteAccount = async () => {
    setErr("");
    setMsg("");
    setDeletingAccount(true);
    try {
      await apiFetch("/volunteers/me/delete-account", {
        method: "POST",
        body: JSON.stringify({
          confirm_text: deleteConfirmText.trim(),
          current_password: deletePassword || undefined
        })
      });
      clearStoredTokens();
      await clearOfflineQr().catch(() => {});
      setDeleteDialogOpen(false);
      toast({ message: "Your account has been permanently deleted.", tone: "info" });
      navigate("/");
      window.location.reload();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Could not delete your account.";
      setErr(message);
      toast({ message, tone: "error" });
      setDeleteDialogOpen(false);
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        {/* Identity Summary Header */}
        <AnimatedCard className="surface-card p-5 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={user?.full_name || "Volunteer avatar"}
                  className="h-16 w-16 shrink-0 rounded-full border border-border object-cover shadow-sm"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-extrabold text-primary-foreground shadow-sm"
                >
                  {user?.full_name?.slice(0, 1) || "V"}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <h1 title={user?.full_name || ""} className="truncate text-xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                  {user?.full_name}
                </h1>
                <div title={user?.email || ""} className="truncate text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {user?.email}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge value={user?.status || "pending"} />
                  <StatusBadge value={user?.background_check_status || "pending"} />
                  <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                    {formatIndianNumber(user?.total_verified_hours ?? 0, 1)} verified hrs
                  </span>
                </div>
              </div>
            </div>

            <label className="btn-tactile inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted">
              <Upload className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Upload Avatar</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                className="sr-only"
                onChange={(e) => {
                  handleUpload("/volunteers/me/avatar", e.target.files?.[0], "avatar");
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </AnimatedCard>

        {msg && (
          <div
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="[overflow-wrap:anywhere]">{msg}</span>
          </div>
        )}
        {err && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="[overflow-wrap:anywhere]">{err}</span>
          </div>
        )}

        {/* Structured Profile & Alert Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Profile, Skills &amp; Alert Preferences</CardTitle>
            <CardDescription>
              Keep your contact details, city pincode, and emergency information up to date for nearby alerts and matching.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSaveProfile} noValidate className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <FieldLabelWithCounter
                    htmlFor={fullNameId}
                    label="Full Name"
                    requiredMark
                    current={fullName.trim().length}
                    max={VALIDATION_LIMITS.fullNameMax}
                  />
                  <Input
                    id={fullNameId}
                    autoComplete="name"
                    maxLength={VALIDATION_LIMITS.fullNameMax}
                    error={Boolean(fieldErrors.fullName)}
                    value={fullName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFullName(val);
                      setFieldError("fullName", validateFullName(val));
                    }}
                    onBlur={() => setFieldError("fullName", validateFullName(fullName))}
                  />
                  {fieldErrors.fullName && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <Label htmlFor={phoneId}>Phone</Label>
                  <Input
                    id={phoneId}
                    type="tel"
                    autoComplete="tel"
                    maxLength={25}
                    error={Boolean(fieldErrors.phone)}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors.phone) setFieldError("phone", validatePhone(e.target.value, "Phone"));
                    }}
                    onBlur={() => setFieldError("phone", validatePhone(phone, "Phone"))}
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <div className="glass-card p-4">
                    <BlinkitLocationPicker
                      lat={lat}
                      lng={lng}
                      onChange={(nextLat, nextLng) => {
                        setLat(nextLat);
                        setLng(nextLng);
                      }}
                      address={{
                        house_building: houseBuilding,
                        street,
                        area,
                        city,
                        state: stateName,
                        pincode,
                        landmark,
                        lat,
                        lng,
                        displayLabel: formatStructuredAddressLine({
                          house_building: houseBuilding,
                          street,
                          area,
                          city,
                          state: stateName,
                          pincode
                        })
                      }}
                      onAddressChange={handleStructuredAddressChange}
                      showStructuredFields={true}
                      label="Pin Your Home / Base Location (Drag Map or Search India)"
                    />
                    {(fieldErrors.city || fieldErrors.pincode) && (
                      <div className="mt-2 space-y-1">
                        {fieldErrors.city && (
                          <p className="text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                            {fieldErrors.city}
                          </p>
                        )}
                        {fieldErrors.pincode && (
                          <p className="text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                            {fieldErrors.pincode}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <FieldLabelWithCounter
                    htmlFor={addressId}
                    label="Full Street Address Summary"
                    current={address.trim().length}
                    max={VALIDATION_LIMITS.addressMax}
                  />
                  <Input
                    id={addressId}
                    autoComplete="street-address"
                    maxLength={VALIDATION_LIMITS.addressMax}
                    error={Boolean(fieldErrors.address)}
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      if (fieldErrors.address) setFieldError("address", validateAddress(e.target.value));
                    }}
                    onBlur={() => setFieldError("address", validateAddress(address))}
                    placeholder="Auto-filled from map pin or enter house/street/locality"
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {fieldErrors.address}
                    </p>
                  )}
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <ChipInput
                    id={skillsId}
                    label="Skills"
                    values={skills}
                    onChange={(next) => {
                      setSkills(next);
                      const res = parseAndValidateTagList(
                        next,
                        "skills",
                        VALIDATION_LIMITS.maxSkills,
                        VALIDATION_LIMITS.maxSkillLen
                      );
                      setFieldError("skills", res.error);
                    }}
                    suggestions={SKILL_SUGGESTIONS}
                    maxItems={VALIDATION_LIMITS.maxSkills}
                    maxItemLength={VALIDATION_LIMITS.maxSkillLen}
                    allowCustom
                    placeholder="Type a skill (max 30 chars) and press Enter"
                    error={fieldErrors.skills}
                    onError={(m) => setFieldError("skills", m)}
                  />
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <ChipInput
                    id={langsId}
                    label="Spoken Languages"
                    values={languages}
                    onChange={(next) => {
                      setLanguages(next);
                      const res = parseAndValidateTagList(
                        next,
                        "languages",
                        VALIDATION_LIMITS.maxLanguages,
                        VALIDATION_LIMITS.maxLanguageLen
                      );
                      setFieldError("languages", res.error);
                    }}
                    suggestions={LANGUAGE_OPTIONS}
                    maxItems={VALIDATION_LIMITS.maxLanguages}
                    maxItemLength={VALIDATION_LIMITS.maxLanguageLen}
                    allowCustom={false}
                    error={fieldErrors.languages}
                    onError={(m) => setFieldError("languages", m)}
                  />
                </div>

                <div className="min-w-0">
                  <Label>Nearby Alert Radius</Label>
                  <Select
                    items={RADIUS_ITEMS}
                    value={alertRadius}
                    onValueChange={(val) => {
                      if (val !== null) setAlertRadius(val);
                    }}
                  >
                    <SelectTrigger aria-label="Nearby Alert Radius">
                      <SelectValue placeholder="Select radius" />
                    </SelectTrigger>
                    <SelectContent>
                      {RADIUS_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={nearbyAlerts}
                      onChange={(e) => setNearbyAlerts(e.target.checked)}
                      className="h-4 w-4 rounded border-input accent-primary"
                    />
                    <span>Notify me when new events open inside my radius</span>
                  </label>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Emergency Contact
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="min-w-0">
                    <FieldLabelWithCounter
                      htmlFor={emNameId}
                      label="Contact Name"
                      current={emName.trim().length}
                      max={VALIDATION_LIMITS.fullNameMax}
                    />
                    <Input
                      id={emNameId}
                      maxLength={VALIDATION_LIMITS.fullNameMax}
                      error={Boolean(fieldErrors.emergencyName)}
                      value={emName}
                      onChange={(e) => {
                        setEmName(e.target.value);
                        if (fieldErrors.emergencyName) {
                          setFieldError("emergencyName", validateEmergencyName(e.target.value));
                        }
                      }}
                      onBlur={() => setFieldError("emergencyName", validateEmergencyName(emName))}
                    />
                    {fieldErrors.emergencyName && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.emergencyName}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={emRelId}>Relation</Label>
                    <Select
                      items={RELATION_OPTIONS}
                      value={emRel}
                      onValueChange={(val) => {
                        const next = val ?? "";
                        setEmRel(next);
                        setFieldError("emergencyRelation", validateEmergencyRelation(next));
                      }}
                    >
                      <SelectTrigger id={emRelId} aria-label="Emergency contact relation">
                        <SelectValue placeholder="Select relation" />
                      </SelectTrigger>
                      <SelectContent>
                        {RELATION_OPTIONS.map((item) => (
                          <SelectItem key={item.value || "none"} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldErrors.emergencyRelation && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.emergencyRelation}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={emPhoneId}>Emergency Phone</Label>
                    <Input
                      id={emPhoneId}
                      type="tel"
                      maxLength={25}
                      error={Boolean(fieldErrors.emergencyPhone)}
                      value={emPhone}
                      onChange={(e) => {
                        setEmPhone(e.target.value);
                        if (fieldErrors.emergencyPhone) {
                          setFieldError("emergencyPhone", validatePhone(e.target.value, "Emergency phone"));
                        }
                      }}
                      onBlur={() => setFieldError("emergencyPhone", validatePhone(emPhone, "Emergency phone"))}
                    />
                    {fieldErrors.emergencyPhone && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.emergencyPhone}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <Button type="submit" loading={savingProfile} disabled={!profileCheck.valid}>
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Private ID Document & QR Security PIN */}
        <div className="grid gap-6 md:grid-cols-2">
          <AnimatedCard delay={0.04}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Private ID Verification Document</span>
                </CardTitle>
                <CardDescription>
                  Stored in private database storage (JPG/PNG/WebP/PDF, max 5 MB). Accessible only by you and NGO Admins.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="btn-tactile inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-95">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{user?.has_id_document ? "Replace ID Document" : "Upload ID Document"}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="sr-only"
                      onChange={(e) => {
                        handleUpload("/volunteers/me/id-document", e.target.files?.[0], "document");
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {user?.has_id_document && (
                    <Button type="button" variant="outline" size="default" onClick={handlePreviewIdDoc}>
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="max-w-[200px] truncate">
                        View Uploaded ID ({user.id_document_meta?.original_name})
                      </span>
                    </Button>
                  )}
                </div>
                {idDocPreviewUrl && <span className="sr-only">{idDocPreviewUrl}</span>}
              </CardContent>
            </Card>
          </AnimatedCard>

          <AnimatedCard delay={0.08}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>QR Login Security PIN</span>
                </CardTitle>
                <CardDescription>
                  Status:{" "}
                  <strong className="text-foreground">
                    {user?.has_qr_pin ? "Configured" : "Not configured"}
                  </strong>
                  . Minimum 6 numeric digits (Argon2id hashed).
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handleSetPin} noValidate className="space-y-3">
                  <div>
                    <Label htmlFor={currentSecretId}>
                      {user?.has_qr_pin ? "Current QR PIN" : "Current Account Password"}
                    </Label>
                    <div className="relative">
                      <Input
                        id={currentSecretId}
                        type={showCurrentSecret ? "text" : "password"}
                        required={Boolean(user?.has_qr_pin)}
                        autoComplete={user?.has_qr_pin ? "off" : "current-password"}
                        value={user?.has_qr_pin ? currentPin : currentPassword}
                        onChange={(e) =>
                          user?.has_qr_pin
                            ? setCurrentPin(e.target.value)
                            : setCurrentPassword(e.target.value)
                        }
                        placeholder={user?.has_qr_pin ? "Enter current QR PIN" : "Enter current password"}
                        className="pr-11 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentSecret((v) => !v)}
                        aria-label={showCurrentSecret ? "Hide current secret" : "Show current secret"}
                        className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:top-0.5"
                      >
                        {showCurrentSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Label htmlFor={newPinId} requiredMark className="mb-0">
                        New 6–12 Digit Numeric PIN
                      </Label>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {pin.length}/{VALIDATION_LIMITS.pinMax}
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id={newPinId}
                        type={showNewPin ? "text" : "password"}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={VALIDATION_LIMITS.pinMax}
                        required
                        error={Boolean(pinError)}
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value);
                          setPinError(e.target.value ? validateQrPin(e.target.value) || "" : "");
                        }}
                        placeholder="Enter 6–12 digit PIN"
                        className="pr-11 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPin((v) => !v)}
                        aria-label={showNewPin ? "Hide new PIN" : "Show new PIN"}
                        className="absolute right-1.5 top-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:top-0.5"
                      >
                        {showNewPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {pinError && <p className="mt-1 text-[11px] text-destructive">{pinError}</p>}
                  </div>

                  <Button type="submit" loading={savingPin} disabled={Boolean(pinValidationError)}>
                    Save QR PIN
                  </Button>
                </form>
              </CardContent>
            </Card>
          </AnimatedCard>
        </div>

        {/* Privacy & Account Data Deletion */}
        <AnimatedCard delay={0.12}>
          <Card className="border-rose-200 dark:border-rose-900/60">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete My Account &amp; Personal Data</span>
              </CardTitle>
              <CardDescription>
                Permanently delete your profile, uploaded ID documents, avatar, sessions, pending applications, and notification tokens. This cannot be undone.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor={deleteConfirmId} requiredMark>
                    Type DELETE to confirm
                  </Label>
                  <Input
                    id={deleteConfirmId}
                    autoComplete="off"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                <div className="min-w-0">
                  <Label htmlFor={deletePasswordId}>
                    Current Password (required for password accounts)
                  </Label>
                  <Input
                    id={deletePasswordId}
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete My Account
              </Button>
            </CardContent>
          </Card>
        </AnimatedCard>

        <ConfirmDialog
          open={deleteDialogOpen}
          title="Permanently delete account?"
          description="Your SevaConnect profile, uploaded ID documents, avatar, active sessions, and future shift spots will be permanently removed."
          confirmLabel="Yes, Delete Forever"
          destructive
          loading={deletingAccount}
          onConfirm={handleDeleteAccount}
          onCancel={() => setDeleteDialogOpen(false)}
        />
      </div>
    </PageTransition>
  );
}
