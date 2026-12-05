import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, ApiError } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";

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

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("New Delhi");
  const [pincode, setPincode] = useState("110001");
  const [address, setAddress] = useState("");
  const [skills, setSkills] = useState<string[]>(["teaching"]);
  const [languages, setLanguages] = useState<string[]>(["en", "hi"]);
  const [days, setDays] = useState<string[]>(["sat", "sun"]);
  const [slots, setSlots] = useState<string[]>(["morning"]);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [idFile, setIdFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const toggleItem = (list: string[], val: string, setter: (v: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register({
        email,
        password,
        full_name: fullName,
        phone,
        city,
        pincode,
        address,
        skills,
        languages,
        availability: { days, slots },
        emergency_contact: {
          name: emergencyName,
          relation: emergencyRelation,
          phone: emergencyPhone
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
    <div className="mx-auto max-w-2xl py-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold">{t("auth.registerTitle")}</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("auth.registerSubtitle")}</p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Password (8+ chars, letter + number) *</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-98..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Pincode</label>
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium">Skills</label>
            <div className="flex flex-wrap gap-2">
              {SKILL_OPTIONS.map((sk) => (
                <button
                  key={sk}
                  type="button"
                  onClick={() => toggleItem(skills, sk, setSkills)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                    skills.includes(sk)
                      ? "bg-teal-700 text-white"
                      : "border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  {sk.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-medium">Available Days</label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleItem(days, d, setDays)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium uppercase ${
                      days.includes(d)
                        ? "bg-teal-700 text-white"
                        : "border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium">Preferred Time Slots</label>
              <div className="flex flex-wrap gap-1.5">
                {SLOT_OPTIONS.map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => toggleItem(slots, sl, setSlots)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize ${
                      slots.includes(sl)
                        ? "bg-teal-700 text-white"
                        : "border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {sl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Emergency Contact Name</label>
              <input
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Relationship</label>
              <input
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Emergency Phone</label>
              <input
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Government / NGO ID Upload (Optional — JPG/PNG/WebP/PDF, max 5 MB)
            </label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setIdFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-dashed border-slate-300 p-2 text-xs dark:border-slate-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? t("common.loading") : "Submit Onboarding Application"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
