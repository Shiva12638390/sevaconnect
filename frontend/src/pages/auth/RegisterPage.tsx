import React, { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldAlert, Upload } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AuthLenisStage } from "../../components/auth/AuthLenisStage";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { ChipInput } from "../../components/ui/ChipInput";
import { CityPincodeFields } from "../../components/ui/CityPincodeFields";
import { FieldLabelWithCounter } from "../../components/ui/FieldMeta";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  EMERGENCY_RELATIONS,
  LANGUAGE_OPTIONS,
  parseAndValidateTagList,
  registerSchema,
  sanitizeText,
  SUGGESTED_SKILLS,
  VALIDATION_LIMITS,
  validateAddress,
  validateCity,
  validateEmail,
  validateEmergencyName,
  validateEmergencyRelation,
  validateFullName,
  validatePassword,
  validatePhone,
  validatePincode,
  validateUploadFile,
  zodToValidationResult
} from "../../lib/schemas";

const SKILL_SUGGESTIONS = SUGGESTED_SKILLS.map((s) => ({
  value: s,
  label: s.replace(/_/g, " ")
}));

const RELATION_OPTIONS = [
  { value: "", label: "Select relation (optional)" },
  ...EMERGENCY_RELATIONS.map((rel) => ({ value: rel, label: rel }))
];

const DAY_OPTIONS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SLOT_OPTIONS = ["morning", "afternoon", "evening"];

export function RegisterPage() {
  const { t } = useTranslation();
  const { register, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const fullNameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const cityId = useId();
  const pincodeId = useId();
  const addressId = useId();
  const skillsId = useId();
  const langsId = useId();
  const emNameId = useId();
  const emRelId = useId();
  const emPhoneId = useId();
  const idUploadId = useId();
  const termsId = useId();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("New Delhi");
  const [pincode, setPincode] = useState("110001");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState("");
  const [skills, setSkills] = useState<string[]>(["teaching"]);
  const [languages, setLanguages] = useState<string[]>(["en", "hi"]);
  const [days, setDays] = useState<string[]>(["sat", "sun"]);
  const [slots, setSlots] = useState<string[]>(["morning"]);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [idFile, setIdFile] = useState<File | null>(null);
  const [idFileError, setIdFileError] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const registerCheck = zodToValidationResult(registerSchema, {
    fullName,
    email,
    password,
    phone,
    city,
    pincode,
    address,
    skills,
    languages,
    emergencyName,
    emergencyRelation,
    emergencyPhone,
    acceptedTerms
  });

  const toggleItem = (list: string[], val: string, setter: (v: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const setFieldError = (key: string, msg: string | null) => {
    setFieldErrors((prev) => {
      if (!msg) {
        if (!prev[key]) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: msg };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors(registerCheck.errors);
    if (!registerCheck.valid || idFileError) {
      const firstErr = idFileError || registerCheck.firstError;
      setError(firstErr);
      toast({ message: firstErr, tone: "error" });
      return;
    }

    setSubmitting(true);
    try {
      await register({
        email: email.trim(),
        password,
        full_name: sanitizeText(fullName),
        phone: phone.trim(),
        city: sanitizeText(city),
        pincode: pincode.trim(),
        address: sanitizeText(address),
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        skills,
        languages,
        availability: { days, slots },
        accepted_terms: true,
        emergency_contact: {
          name: sanitizeText(emergencyName),
          relation: sanitizeText(emergencyRelation),
          phone: emergencyPhone.trim()
        }
      });

      if (idFile) {
        const fd = new FormData();
        fd.append("file", idFile);
        await apiFetch("/volunteers/me/id-document", { method: "POST", body: fd });
        await refreshUser();
      }
      toast({ message: "Welcome to SevaConnect! Application submitted.", tone: "success" });
      navigate("/dashboard");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Registration failed.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLenisStage
      badge="Application Steps"
      chapters={[
        { id: "reg-identity", label: "Account" },
        { id: "reg-location", label: "Location & Skills" },
        { id: "reg-emergency", label: "Safety & ID" },
        { id: "reg-submit", label: "Confirm" }
      ]}
    >
      <PageTransition>
        <div className="mx-auto w-full min-w-0 max-w-2xl py-2 sm:py-4">
        <Card>
          <CardContent className="p-5 sm:p-7">
            <div className="border-b border-border pb-4">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                Volunteer Onboarding
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                {t("auth.registerTitle")}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {t("auth.registerSubtitle")}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex min-w-0 items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 [overflow-wrap:anywhere] dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 min-w-0 space-y-6">
              {/* Section 1: Account */}
              <section id="reg-identity" className="scroll-mt-24 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary font-mono text-[11px] text-primary">
                    01
                  </span>
                  <span>Account &amp; Contact</span>
                </div>

                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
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
                      required
                      maxLength={VALIDATION_LIMITS.fullNameMax}
                      autoComplete="name"
                      error={Boolean(fieldErrors.fullName)}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fieldErrors.fullName) setFieldError("fullName", validateFullName(e.target.value));
                      }}
                      onBlur={() => setFieldError("fullName", validateFullName(fullName))}
                      placeholder="Aarav Desai"
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.fullName}
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <Label htmlFor={emailId} requiredMark>
                      Email
                    </Label>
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
                        if (fieldErrors.email) setFieldError("email", validateEmail(e.target.value));
                      }}
                      onBlur={() => setFieldError("email", validateEmail(email))}
                      placeholder="aarav@example.org"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <Label htmlFor={passwordId} requiredMark>
                      Password (8+ chars, letter + number)
                    </Label>
                    <div className="relative min-w-0">
                      <Input
                        id={passwordId}
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        maxLength={VALIDATION_LIMITS.passwordMax}
                        error={Boolean(fieldErrors.password)}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (fieldErrors.password) setFieldError("password", validatePassword(e.target.value));
                        }}
                        onBlur={() => setFieldError("password", validatePassword(password))}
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
                    {fieldErrors.password && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.password}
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
                      placeholder="+91-9810010001"
                    />
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Section 2: Location & Skills */}
              <section id="reg-location" className="scroll-mt-24 space-y-4 border-t border-border pt-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary font-mono text-[11px] text-primary">
                    02
                  </span>
                  <span>Location, Skills &amp; Languages</span>
                </div>

                <CityPincodeFields
                  cityId={cityId}
                  pincodeId={pincodeId}
                  city={city}
                  pincode={pincode}
                  cityError={fieldErrors.city}
                  pincodeError={fieldErrors.pincode}
                  onCityChange={(val) => {
                    setCity(val);
                    if (fieldErrors.city) setFieldError("city", validateCity(val));
                  }}
                  onPincodeChange={(val) => {
                    setPincode(val);
                    if (fieldErrors.pincode) setFieldError("pincode", validatePincode(val));
                  }}
                  onCityBlur={() => setFieldError("city", validateCity(city))}
                  onPincodeBlur={() => setFieldError("pincode", validatePincode(pincode))}
                  onCoordsResolved={(lat, lng) => setCoords({ lat, lng })}
                />

                <div className="min-w-0">
                  <FieldLabelWithCounter
                    htmlFor={addressId}
                    label="Address"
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
                    placeholder="Street, locality, or landmark"
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {fieldErrors.address}
                    </p>
                  )}
                </div>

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
                  onError={(msg) => setFieldError("skills", msg)}
                />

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
                  onError={(msg) => setFieldError("languages", msg)}
                  helperText="Select one or more languages you can coordinate in."
                />
              </section>

              {/* Section 3: Availability & Safety */}
              <section id="reg-emergency" className="scroll-mt-24 space-y-4 border-t border-border pt-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary font-mono text-[11px] text-primary">
                    03
                  </span>
                  <span>Availability, Emergency Contact &amp; Verification</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Available Days</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_OPTIONS.map((d) => {
                        const active = days.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleItem(days, d, setDays)}
                            className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold uppercase transition-colors ${
                              active
                                ? "bg-[#0A5C53] text-white shadow-sm dark:bg-[#3FBFAD] dark:text-[#06201C]"
                                : "border border-border bg-card text-foreground/80 hover:bg-muted"
                            }`}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <Label>Preferred Time Slots</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {SLOT_OPTIONS.map((sl) => {
                        const active = slots.includes(sl);
                        return (
                          <button
                            key={sl}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleItem(slots, sl, setSlots)}
                            className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                              active
                                ? "bg-[#0A5C53] text-white shadow-sm dark:bg-[#3FBFAD] dark:text-[#06201C]"
                                : "border border-border bg-card text-foreground/80 hover:bg-muted"
                            }`}
                          >
                            {sl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                  <div className="min-w-0">
                    <FieldLabelWithCounter
                      htmlFor={emNameId}
                      label="Emergency Contact"
                      current={emergencyName.trim().length}
                      max={VALIDATION_LIMITS.fullNameMax}
                    />
                    <Input
                      id={emNameId}
                      maxLength={VALIDATION_LIMITS.fullNameMax}
                      error={Boolean(fieldErrors.emergencyName)}
                      value={emergencyName}
                      onChange={(e) => {
                        setEmergencyName(e.target.value);
                        if (fieldErrors.emergencyName) {
                          setFieldError("emergencyName", validateEmergencyName(e.target.value));
                        }
                      }}
                      onBlur={() => setFieldError("emergencyName", validateEmergencyName(emergencyName))}
                      placeholder="Sunita Desai"
                    />
                    {fieldErrors.emergencyName && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.emergencyName}
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <Label htmlFor={emRelId}>Relationship</Label>
                    <Select
                      items={RELATION_OPTIONS}
                      value={emergencyRelation}
                      onValueChange={(val) => {
                        const next = val ?? "";
                        setEmergencyRelation(next);
                        setFieldError("emergencyRelation", validateEmergencyRelation(next));
                      }}
                    >
                      <SelectTrigger id={emRelId} aria-label="Emergency contact relationship">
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
                      value={emergencyPhone}
                      onChange={(e) => {
                        setEmergencyPhone(e.target.value);
                        if (fieldErrors.emergencyPhone) {
                          setFieldError("emergencyPhone", validatePhone(e.target.value, "Emergency phone"));
                        }
                      }}
                      onBlur={() => setFieldError("emergencyPhone", validatePhone(emergencyPhone, "Emergency phone"))}
                      placeholder="+91-9810010002"
                    />
                    {fieldErrors.emergencyPhone && (
                      <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                        {fieldErrors.emergencyPhone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <Label htmlFor={idUploadId}>
                    Government / NGO ID Upload (Optional — JPG/PNG/WebP/PDF, max 5 MB)
                  </Label>
                  <div className="flex items-center gap-2 rounded-xl border border-dashed border-input bg-muted/30 p-3">
                    <Upload className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <input
                      id={idUploadId}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (!file) {
                          setIdFile(null);
                          setIdFileError("");
                          return;
                        }
                        const fileErr = validateUploadFile(file, { label: "ID Document" });
                        if (fileErr) {
                          setIdFile(null);
                          setIdFileError(fileErr);
                          toast({ message: fileErr, tone: "error" });
                          e.target.value = "";
                        } else {
                          setIdFile(file);
                          setIdFileError("");
                        }
                      }}
                      className="w-full min-w-0 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-3 file:py-1 file:text-xs file:font-semibold file:text-secondary-foreground"
                    />
                  </div>
                  {idFileError && (
                    <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">
                      {idFileError}
                    </p>
                  )}
                </div>

                <div id="reg-submit" className="scroll-mt-24 min-w-0 rounded-2xl border border-border bg-muted/30 p-3.5">
                  <label htmlFor={termsId} className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground/90">
                    <input
                      id={termsId}
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (e.target.checked) setFieldError("acceptedTerms", null);
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-input text-primary focus:ring-2 focus:ring-ring"
                    />
                    <span>
                      I have read and agree to the{" "}
                      <Link
                        to="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-primary hover:underline"
                      >
                        Privacy Policy
                      </Link>{" "}
                      and{" "}
                      <Link
                        to="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-primary hover:underline"
                      >
                        Terms of Service
                      </Link>
                      .
                    </span>
                  </label>
                  {fieldErrors.acceptedTerms && (
                    <p className="mt-1.5 text-[11px] font-medium text-destructive">{fieldErrors.acceptedTerms}</p>
                  )}
                </div>
              </section>

              <Button
                type="submit"
                loading={submitting}
                disabled={!registerCheck.valid || Boolean(idFileError)}
                size="lg"
                className="w-full"
              >
                Submit Onboarding Application
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-muted-foreground">
              Already registered?{" "}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
    </AuthLenisStage>
  );
}
