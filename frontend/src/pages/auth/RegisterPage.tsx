import React, { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldAlert, Upload } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useAuth } from "../../contexts/AuthContext";
import { validateRegisterForm } from "../../lib/validation";

const SKILL_OPTIONS = [
  "teaching",
  "first_aid",
  "medical",
  "logistics",
  "driving",
  "cooking",
  "food_distribution",
  "environment",
  "counseling",
  "it_support",
  "translation"
];

const DAY_OPTIONS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SLOT_OPTIONS = ["morning", "afternoon", "evening"];

export function RegisterPage() {
  const { t } = useTranslation();
  const { register, refreshUser } = useAuth();
  const navigate = useNavigate();

  const fullNameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const cityId = useId();
  const pincodeId = useId();
  const addressId = useId();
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
  const [address, setAddress] = useState("");
  const [skills, setSkills] = useState<string[]>(["teaching"]);
  const [languages] = useState<string[]>(["en", "hi"]);
  const [days, setDays] = useState<string[]>(["sat", "sun"]);
  const [slots, setSlots] = useState<string[]>(["morning"]);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [idFile, setIdFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const toggleItem = (list: string[], val: string, setter: (v: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const check = validateRegisterForm({
      fullName,
      email,
      password,
      phone,
      city,
      pincode,
      address,
      emergencyPhone,
      acceptedTerms
    });
    setFieldErrors(check.errors);
    if (!check.valid) {
      setError(check.firstError);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        address: address.trim(),
        skills,
        languages,
        availability: { days, slots },
        accepted_terms: true,
        emergency_contact: {
          name: emergencyName.trim(),
          relation: emergencyRelation.trim(),
          phone: emergencyPhone.trim()
        }
      });

      if (idFile) {
        const fd = new FormData();
        fd.append("file", idFile);
        await apiFetch("/volunteers/me/id-document", { method: "POST", body: fd });
        await refreshUser();
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full min-w-0 max-w-2xl py-4 sm:py-6">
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
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary font-mono text-[11px] text-primary">
                    01
                  </span>
                  <span>Account &amp; Contact</span>
                </div>

                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor={fullNameId} requiredMark>
                      Full Name
                    </Label>
                    <Input
                      id={fullNameId}
                      required
                      autoComplete="name"
                      error={Boolean(fieldErrors.fullName)}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearFieldError("fullName");
                      }}
                      placeholder="Aarav Desai"
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.fullName}</p>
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
                        clearFieldError("email");
                      }}
                      placeholder="aarav@example.org"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.email}</p>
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
                        error={Boolean(fieldErrors.password)}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError("password");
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
                    {fieldErrors.password && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.password}</p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <Label htmlFor={phoneId}>Phone</Label>
                    <Input
                      id={phoneId}
                      type="tel"
                      autoComplete="tel"
                      error={Boolean(fieldErrors.phone)}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        clearFieldError("phone");
                      }}
                      placeholder="+91-9810010001"
                    />
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.phone}</p>
                    )}
                  </div>
                </div>
              </section>

              {/* Section 2: Location & Skills */}
              <section className="space-y-4 border-t border-border pt-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary font-mono text-[11px] text-primary">
                    02
                  </span>
                  <span>Location &amp; Skills</span>
                </div>

                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor={cityId}>City</Label>
                    <Input
                      id={cityId}
                      autoComplete="address-level2"
                      error={Boolean(fieldErrors.city)}
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        clearFieldError("city");
                      }}
                    />
                    {fieldErrors.city && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.city}</p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <Label htmlFor={pincodeId}>Pincode (6 digits)</Label>
                    <Input
                      id={pincodeId}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      spellCheck={false}
                      error={Boolean(fieldErrors.pincode)}
                      value={pincode}
                      onChange={(e) => {
                        setPincode(e.target.value);
                        clearFieldError("pincode");
                      }}
                      placeholder="110001"
                    />
                    {fieldErrors.pincode && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.pincode}</p>
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <Label htmlFor={addressId}>Address</Label>
                  <Input
                    id={addressId}
                    autoComplete="street-address"
                    error={Boolean(fieldErrors.address)}
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      clearFieldError("address");
                    }}
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 text-[11px] text-destructive">{fieldErrors.address}</p>
                  )}
                </div>

                <div>
                  <Label>Skills</Label>
                  <div className="flex flex-wrap gap-2">
                    {SKILL_OPTIONS.map((sk) => {
                      const active = skills.includes(sk);
                      return (
                        <button
                          key={sk}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleItem(skills, sk, setSkills)}
                          className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "border border-border bg-card text-foreground/80 hover:bg-muted"
                          }`}
                        >
                          {sk.replace(/_/g, " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Section 3: Availability & Safety */}
              <section className="space-y-4 border-t border-border pt-5">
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
                                ? "bg-primary text-primary-foreground"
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
                                ? "bg-primary text-primary-foreground"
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
                    <Label htmlFor={emNameId}>Emergency Contact</Label>
                    <Input
                      id={emNameId}
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                    />
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={emRelId}>Relationship</Label>
                    <Input
                      id={emRelId}
                      value={emergencyRelation}
                      onChange={(e) => setEmergencyRelation(e.target.value)}
                    />
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={emPhoneId}>Emergency Phone</Label>
                    <Input
                      id={emPhoneId}
                      type="tel"
                      error={Boolean(fieldErrors.emergencyPhone)}
                      value={emergencyPhone}
                      onChange={(e) => {
                        setEmergencyPhone(e.target.value);
                        clearFieldError("emergencyPhone");
                      }}
                    />
                    {fieldErrors.emergencyPhone && (
                      <p className="mt-1 text-[11px] text-destructive">{fieldErrors.emergencyPhone}</p>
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
                      onChange={(e) => setIdFile(e.target.files?.[0] || null)}
                      className="w-full min-w-0 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-secondary file:px-3 file:py-1 file:text-xs file:font-semibold file:text-secondary-foreground"
                    />
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-border bg-muted/30 p-3.5">
                  <label htmlFor={termsId} className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground/90">
                    <input
                      id={termsId}
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        clearFieldError("acceptedTerms");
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

              <Button type="submit" loading={submitting} size="lg" className="w-full">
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
  );
}
