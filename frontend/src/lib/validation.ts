export const VALIDATION_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 50,
  passwordMin: 8,
  passwordMax: 128,
  pinMin: 6,
  pinMax: 12,
  cityMin: 2,
  cityMax: 40,
  addressMin: 3,
  addressMax: 120,
  bioMax: 500,
  manualNotesMax: 500,
  manualDurationMaxHours: 48,
  eventTitleMin: 3,
  eventTitleMax: 160,
  eventDescMin: 10,
  eventDescMax: 4000,
  causeMin: 2,
  causeMax: 80,
  shiftTitleMin: 2,
  shiftTitleMax: 120,
  announcementTitleMin: 3,
  announcementTitleMax: 160,
  announcementBodyMin: 5,
  announcementBodyMax: 4000,
  calloutTitleMin: 3,
  calloutTitleMax: 160,
  calloutMessageMin: 5,
  calloutMessageMax: 2000,
  calloutRadiusMin: 1,
  calloutRadiusMax: 100,
  bulkSubjectMin: 3,
  bulkSubjectMax: 160,
  bulkBodyMin: 5,
  bulkBodyMax: 5000,
  maxSkills: 10,
  maxSkillLen: 30,
  maxLanguages: 10,
  maxLanguageLen: 30,
  maxListItems: 10,
  maxListItemLen: 30
} as const;

export const EMERGENCY_RELATIONS = ["Parent", "Spouse", "Sibling", "Friend", "Other"] as const;
export type EmergencyRelation = (typeof EMERGENCY_RELATIONS)[number];

export const SUGGESTED_SKILLS = [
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
  "translation",
  "elder_care",
  "disaster_relief"
] as const;

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "kn", label: "Kannada" },
  { value: "ta", label: "Tamil" },
  { value: "te", label: "Telugu" },
  { value: "mr", label: "Marathi" },
  { value: "bn", label: "Bengali" },
  { value: "gu", label: "Gujarati" },
  { value: "ml", label: "Malayalam" },
  { value: "pa", label: "Punjabi" },
  { value: "or", label: "Odia" },
  { value: "ur", label: "Urdu" }
] as const;

export const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;
export const QR_PIN_REGEX = /^\d{6,12}$/;
export const PHONE_ALLOWED_REGEX = /^[+\d\s\-()]+$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  firstError: string;
}

function buildResult(errors: Record<string, string>): ValidationResult {
  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    firstError: keys.length > 0 ? errors[keys[0]] : ""
  };
}

export function normalizeText(value: string): string {
  return (value || "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

function detectAllowedScript(ch: string): string | null {
  const cp = ch.codePointAt(0);
  if (cp === undefined) return null;
  if (!/[\p{L}\p{M}]/u.test(ch)) return null;

  // Latin letters: Basic Latin, Latin-1 Supplement letters, Latin Extended-A, standard diacritic marks (excludes IPA/phonetic lookalikes)
  if (
    (cp >= 0x0041 && cp <= 0x005a) ||
    (cp >= 0x0061 && cp <= 0x007a) ||
    (cp >= 0x00c0 && cp <= 0x00d6) ||
    (cp >= 0x00d8 && cp <= 0x00f6) ||
    (cp >= 0x00f8 && cp <= 0x00ff) ||
    (cp >= 0x0100 && cp <= 0x017f) ||
    (cp >= 0x0300 && cp <= 0x036f)
  ) {
    return "latin";
  }
  if ((cp >= 0x0900 && cp <= 0x0963) || (cp >= 0x0971 && cp <= 0x097f)) return "devanagari";
  if ((cp >= 0x0980 && cp <= 0x09e3) || (cp >= 0x09ea && cp <= 0x09ff)) return "bengali";
  if ((cp >= 0x0a00 && cp <= 0x0a65) || (cp >= 0x0a70 && cp <= 0x0a7f)) return "gurmukhi";
  if ((cp >= 0x0a80 && cp <= 0x0ae5) || (cp >= 0x0af0 && cp <= 0x0aff)) return "gujarati";
  if ((cp >= 0x0b00 && cp <= 0x0b65) || (cp >= 0x0b70 && cp <= 0x0b7f)) return "odia";
  if ((cp >= 0x0b80 && cp <= 0x0be5) || (cp >= 0x0bf0 && cp <= 0x0bff)) return "tamil";
  if ((cp >= 0x0c00 && cp <= 0x0c65) || (cp >= 0x0c70 && cp <= 0x0c7f)) return "telugu";
  if ((cp >= 0x0c80 && cp <= 0x0ce5) || (cp >= 0x0cf0 && cp <= 0x0cff)) return "kannada";
  if ((cp >= 0x0d00 && cp <= 0x0d65) || (cp >= 0x0d70 && cp <= 0x0d7f)) return "malayalam";
  return null;
}

export function validateSingleScriptName(
  value: string,
  label: string,
  minLen: number,
  maxLen: number,
  allowEmpty = false
): string | null {
  const cleaned = normalizeText(value).replace(/\u2019/g, "'");
  if (allowEmpty && cleaned === "") return null;
  if (cleaned.length < minLen) {
    return `${label} must be at least ${minLen} characters.`;
  }
  if (cleaned.length > maxLen) {
    return `${label} must be at most ${maxLen} characters.`;
  }

  const scripts = new Set<string>();
  let letterCount = 0;
  for (const ch of cleaned) {
    if (ch === " " || ch === "." || ch === "'" || ch === "-") continue;
    const script = detectAllowedScript(ch);
    if (!script) {
      return `${label} may only use letters from one script (Latin or one Indian script) plus spaces, ., ', or -.`;
    }
    scripts.add(script);
    if (/\p{L}/u.test(ch)) {
      letterCount += 1;
    }
  }
  if (letterCount < 2) {
    return `${label} must contain at least 2 letters.`;
  }
  if (scripts.size > 1) {
    return `${label} cannot mix letters from multiple scripts.`;
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return "Email address is required.";
  if (!EMAIL_REGEX.test(cleaned)) return "Enter a valid email address.";
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return "Password is required.";
  if (value !== value.trim()) return "Password must not start or end with whitespace.";
  if (value.length < VALIDATION_LIMITS.passwordMin) {
    return `Password must be at least ${VALIDATION_LIMITS.passwordMin} characters long.`;
  }
  if (value.length > VALIDATION_LIMITS.passwordMax) {
    return `Password must be at most ${VALIDATION_LIMITS.passwordMax} characters.`;
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function validateFullName(
  value: string,
  options?: { allowEmpty?: boolean; label?: string }
): string | null {
  return validateSingleScriptName(
    value,
    options?.label || "Full name",
    VALIDATION_LIMITS.fullNameMin,
    VALIDATION_LIMITS.fullNameMax,
    Boolean(options?.allowEmpty)
  );
}

export function validateEmergencyName(value: string): string | null {
  return validateSingleScriptName(
    value,
    "Emergency contact name",
    VALIDATION_LIMITS.fullNameMin,
    VALIDATION_LIMITS.fullNameMax,
    true
  );
}

export function validateEmergencyRelation(value: string): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
  const match = EMERGENCY_RELATIONS.some((rel) => rel.toLowerCase() === cleaned.toLowerCase());
  if (!match) {
    return "Select Parent, Spouse, Sibling, Friend, or Other.";
  }
  return null;
}

export function validateCity(value: string, options?: { required?: boolean }): string | null {
  return validateSingleScriptName(
    value,
    "City",
    VALIDATION_LIMITS.cityMin,
    VALIDATION_LIMITS.cityMax,
    !options?.required
  );
}

export function validateAddress(value: string, options?: { required?: boolean }): string | null {
  const cleaned = normalizeText(value);
  if (!cleaned) {
    return options?.required ? `Address must be ${VALIDATION_LIMITS.addressMin} to ${VALIDATION_LIMITS.addressMax} characters.` : null;
  }
  if (options?.required && cleaned.length < VALIDATION_LIMITS.addressMin) {
    return `Address must be ${VALIDATION_LIMITS.addressMin} to ${VALIDATION_LIMITS.addressMax} characters.`;
  }
  if (cleaned.length > VALIDATION_LIMITS.addressMax) {
    return `Address must be at most ${VALIDATION_LIMITS.addressMax} characters.`;
  }
  return null;
}

export function validatePhone(value: string, label = "Phone"): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
  if (!PHONE_ALLOWED_REGEX.test(cleaned)) {
    return `${label} may contain only digits, spaces, +, -, and parentheses.`;
  }
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return `${label} must contain 10 to 15 digits.`;
  }
  return null;
}

export function validatePincode(value: string, options?: { required?: boolean }): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) {
    return options?.required ? "Pincode must be a valid 6-digit Indian postal code (e.g. 110001)." : null;
  }
  if (!INDIAN_PINCODE_REGEX.test(cleaned)) {
    return "Pincode must be a valid 6-digit Indian postal code (e.g. 110001).";
  }
  return null;
}

export function validateQrPin(value: string): string | null {
  const cleaned = (value || "").trim();
  if (!QR_PIN_REGEX.test(cleaned)) {
    return "QR PIN must be 6 to 12 numeric digits.";
  }
  return null;
}

export function parseAndValidateTagList(
  items: string[],
  label: string,
  maxItems: number = VALIDATION_LIMITS.maxListItems,
  maxItemLen: number = VALIDATION_LIMITS.maxListItemLen
): { values: string[]; error: string | null } {
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const item = normalizeText(raw || "");
    if (!item) continue;
    if (item.length > maxItemLen) {
      return {
        values: [],
        error: `Each ${label} entry must be at most ${maxItemLen} characters.`
      };
    }
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(item);
    }
  }
  if (cleaned.length > maxItems) {
    return { values: [], error: `${label} may contain at most ${maxItems} items.` };
  }
  return { values: cleaned, error: null };
}

export function validateRegisterForm(input: {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  city: string;
  pincode: string;
  address: string;
  skills?: string[];
  languages?: string[];
  emergencyName?: string;
  emergencyRelation?: string;
  emergencyPhone: string;
  acceptedTerms?: boolean;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const nameErr = validateFullName(input.fullName);
  if (nameErr) errors.fullName = nameErr;

  const emailErr = validateEmail(input.email);
  if (emailErr) errors.email = emailErr;

  const pwErr = validatePassword(input.password);
  if (pwErr) errors.password = pwErr;

  const phoneErr = validatePhone(input.phone, "Phone");
  if (phoneErr) errors.phone = phoneErr;

  const cityErr = validateCity(input.city);
  if (cityErr) errors.city = cityErr;

  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

  const addrErr = validateAddress(input.address);
  if (addrErr) errors.address = addrErr;

  if (input.skills) {
    const skillCheck = parseAndValidateTagList(
      input.skills,
      "skills",
      VALIDATION_LIMITS.maxSkills,
      VALIDATION_LIMITS.maxSkillLen
    );
    if (skillCheck.error) errors.skills = skillCheck.error;
  }

  if (input.languages) {
    const langCheck = parseAndValidateTagList(
      input.languages,
      "languages",
      VALIDATION_LIMITS.maxLanguages,
      VALIDATION_LIMITS.maxLanguageLen
    );
    if (langCheck.error) errors.languages = langCheck.error;
  }

  if (input.emergencyName !== undefined) {
    const emNameErr = validateEmergencyName(input.emergencyName);
    if (emNameErr) errors.emergencyName = emNameErr;
  }
  if (input.emergencyRelation !== undefined) {
    const emRelErr = validateEmergencyRelation(input.emergencyRelation);
    if (emRelErr) errors.emergencyRelation = emRelErr;
  }

  const emPhoneErr = validatePhone(input.emergencyPhone, "Emergency phone");
  if (emPhoneErr) errors.emergencyPhone = emPhoneErr;

  if (input.acceptedTerms === false) {
    errors.acceptedTerms = "You must agree to the Privacy Policy and Terms of Service.";
  }

  return buildResult(errors);
}

export function validateProfileForm(input: {
  fullName: string;
  phone: string;
  city: string;
  pincode: string;
  address: string;
  skills: string[];
  languages: string[];
  alertRadiusKm: number;
  emergencyName?: string;
  emergencyRelation?: string;
  emergencyPhone: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const nameErr = validateFullName(input.fullName);
  if (nameErr) errors.fullName = nameErr;

  const phoneErr = validatePhone(input.phone, "Phone");
  if (phoneErr) errors.phone = phoneErr;

  const cityErr = validateCity(input.city);
  if (cityErr) errors.city = cityErr;

  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

  const addrErr = validateAddress(input.address);
  if (addrErr) errors.address = addrErr;

  const skillCheck = parseAndValidateTagList(
    input.skills,
    "skills",
    VALIDATION_LIMITS.maxSkills,
    VALIDATION_LIMITS.maxSkillLen
  );
  if (skillCheck.error) errors.skills = skillCheck.error;

  const langCheck = parseAndValidateTagList(
    input.languages,
    "languages",
    VALIDATION_LIMITS.maxLanguages,
    VALIDATION_LIMITS.maxLanguageLen
  );
  if (langCheck.error) errors.languages = langCheck.error;

  if (!Number.isFinite(input.alertRadiusKm) || input.alertRadiusKm < 5 || input.alertRadiusKm > 100) {
    errors.alertRadiusKm = "Alert radius must be between 5 and 100 km.";
  }

  if (input.emergencyName !== undefined) {
    const emNameErr = validateEmergencyName(input.emergencyName);
    if (emNameErr) errors.emergencyName = emNameErr;
  }
  if (input.emergencyRelation !== undefined) {
    const emRelErr = validateEmergencyRelation(input.emergencyRelation);
    if (emRelErr) errors.emergencyRelation = emRelErr;
  }

  const emPhoneErr = validatePhone(input.emergencyPhone, "Emergency phone");
  if (emPhoneErr) errors.emergencyPhone = emPhoneErr;

  return buildResult(errors);
}

export function validateManualHoursRequestForm(
  input: {
    eventId: string;
    volunteerId?: string;
    isStaff?: boolean;
    checkIn: string;
    checkOut: string;
    notes: string;
  },
  nowMs: number = Date.now()
): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.eventId) {
    errors.eventId = "Select an event.";
  }
  if (input.isStaff && !input.volunteerId) {
    errors.volunteerId = "Select a volunteer.";
  }

  const startMs = input.checkIn ? new Date(input.checkIn).getTime() : NaN;
  const endMs = input.checkOut ? new Date(input.checkOut).getTime() : NaN;

  if (!input.checkIn || !Number.isFinite(startMs)) {
    errors.checkIn = "Enter a valid check-in date and time.";
  } else if (startMs > nowMs) {
    errors.checkIn = "Check-in time cannot be in the future.";
  }

  if (!input.checkOut || !Number.isFinite(endMs)) {
    errors.checkOut = "Enter a valid check-out date and time.";
  } else if (endMs > nowMs) {
    errors.checkOut = "Check-out time cannot be in the future.";
  } else if (Number.isFinite(startMs)) {
    if (endMs <= startMs) {
      errors.checkOut = "Check-out time must be after check-in time.";
    } else if ((endMs - startMs) / 3600000 > VALIDATION_LIMITS.manualDurationMaxHours) {
      errors.checkOut = `A single attendance log cannot exceed ${VALIDATION_LIMITS.manualDurationMaxHours} hours.`;
    }
  }

  if (normalizeText(input.notes).length > VALIDATION_LIMITS.manualNotesMax) {
    errors.notes = `Notes cannot exceed ${VALIDATION_LIMITS.manualNotesMax} characters.`;
  }

  return buildResult(errors);
}

export function validateResetPasswordForm(token: string, newPassword: string): ValidationResult {
  const errors: Record<string, string> = {};
  const tok = (token || "").trim();
  if (tok.length < 16 || tok.length > 256) {
    errors.token = "Reset token must be 16 to 256 characters.";
  }
  const pwErr = validatePassword(newPassword);
  if (pwErr) errors.newPassword = pwErr;
  return buildResult(errors);
}

export function validateEventForm(input: {
  title: string;
  description: string;
  cause: string;
  address: string;
  city: string;
  pincode: string;
  startAt: string;
  endAt: string;
  volunteersNeeded: number;
  requiredSkills?: string[];
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = normalizeText(input.title);
  if (title.length < VALIDATION_LIMITS.eventTitleMin || title.length > VALIDATION_LIMITS.eventTitleMax) {
    errors.title = `Event title must be ${VALIDATION_LIMITS.eventTitleMin} to ${VALIDATION_LIMITS.eventTitleMax} characters.`;
  }
  const desc = normalizeText(input.description);
  if (desc.length < VALIDATION_LIMITS.eventDescMin || desc.length > VALIDATION_LIMITS.eventDescMax) {
    errors.description = `Event description must be ${VALIDATION_LIMITS.eventDescMin} to ${VALIDATION_LIMITS.eventDescMax} characters.`;
  }
  const cause = normalizeText(input.cause);
  if (cause.length < VALIDATION_LIMITS.causeMin || cause.length > VALIDATION_LIMITS.causeMax) {
    errors.cause = `Cause must be ${VALIDATION_LIMITS.causeMin} to ${VALIDATION_LIMITS.causeMax} characters.`;
  }
  const addrErr = validateAddress(input.address, { required: true });
  if (addrErr) errors.address = addrErr;

  const cityErr = validateCity(input.city, { required: true });
  if (cityErr) errors.city = cityErr;

  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

  if (input.requiredSkills) {
    const skCheck = parseAndValidateTagList(
      input.requiredSkills,
      "skills",
      VALIDATION_LIMITS.maxSkills,
      VALIDATION_LIMITS.maxSkillLen
    );
    if (skCheck.error) errors.skills = skCheck.error;
  }

  const sTime = new Date(input.startAt).getTime();
  const eTime = new Date(input.endAt).getTime();
  if (!Number.isFinite(sTime) || !Number.isFinite(eTime)) {
    errors.schedule = "Valid start and end times are required.";
  } else if (eTime <= sTime) {
    errors.schedule = "Event end time must be after start time.";
  }

  if (!Number.isInteger(input.volunteersNeeded) || input.volunteersNeeded < 1 || input.volunteersNeeded > 5000) {
    errors.volunteersNeeded = "Volunteers needed must be between 1 and 5,000.";
  }

  return buildResult(errors);
}

export function validateShiftForm(input: {
  title: string;
  startAt: string;
  endAt: string;
  capacity: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = normalizeText(input.title);
  if (title.length < VALIDATION_LIMITS.shiftTitleMin || title.length > VALIDATION_LIMITS.shiftTitleMax) {
    errors.title = `Shift title must be ${VALIDATION_LIMITS.shiftTitleMin} to ${VALIDATION_LIMITS.shiftTitleMax} characters.`;
  }
  const sTime = new Date(input.startAt).getTime();
  const eTime = new Date(input.endAt).getTime();
  if (!Number.isFinite(sTime) || !Number.isFinite(eTime)) {
    errors.schedule = "Valid shift start and end times are required.";
  } else if (eTime <= sTime) {
    errors.schedule = "Shift end time must be after start time.";
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 1000) {
    errors.capacity = "Shift capacity must be between 1 and 1,000.";
  }
  return buildResult(errors);
}

export function validateAnnouncementForm(input: {
  title: string;
  body: string;
  scope: "global" | "event";
  eventId: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = normalizeText(input.title);
  if (title.length < VALIDATION_LIMITS.announcementTitleMin || title.length > VALIDATION_LIMITS.announcementTitleMax) {
    errors.title = `Announcement title must be ${VALIDATION_LIMITS.announcementTitleMin} to ${VALIDATION_LIMITS.announcementTitleMax} characters.`;
  }
  const body = normalizeText(input.body);
  if (body.length < VALIDATION_LIMITS.announcementBodyMin || body.length > VALIDATION_LIMITS.announcementBodyMax) {
    errors.body = `Announcement message must be ${VALIDATION_LIMITS.announcementBodyMin} to ${VALIDATION_LIMITS.announcementBodyMax} characters.`;
  }
  if (input.scope === "event" && !(input.eventId || "").trim()) {
    errors.eventId = "An event must be selected for event-scoped announcements.";
  }
  return buildResult(errors);
}

export function validateEmergencyCalloutForm(input: {
  title: string;
  message: string;
  urgency: string;
  city?: string;
  radiusKm: number;
  requiredSkills?: string[];
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = normalizeText(input.title);
  if (title.length < VALIDATION_LIMITS.calloutTitleMin || title.length > VALIDATION_LIMITS.calloutTitleMax) {
    errors.title = `Call-out title must be ${VALIDATION_LIMITS.calloutTitleMin} to ${VALIDATION_LIMITS.calloutTitleMax} characters.`;
  }
  const message = normalizeText(input.message);
  if (message.length < VALIDATION_LIMITS.calloutMessageMin || message.length > VALIDATION_LIMITS.calloutMessageMax) {
    errors.message = `Call-out message must be ${VALIDATION_LIMITS.calloutMessageMin} to ${VALIDATION_LIMITS.calloutMessageMax} characters.`;
  }
  if (input.urgency !== "high" && input.urgency !== "critical") {
    errors.urgency = "Urgency must be high or critical.";
  }
  if (input.city !== undefined) {
    const cityErr = validateCity(input.city);
    if (cityErr) errors.city = cityErr;
  }
  if (
    !Number.isFinite(input.radiusKm) ||
    input.radiusKm < VALIDATION_LIMITS.calloutRadiusMin ||
    input.radiusKm > VALIDATION_LIMITS.calloutRadiusMax
  ) {
    errors.radiusKm = `Radius must be between ${VALIDATION_LIMITS.calloutRadiusMin} and ${VALIDATION_LIMITS.calloutRadiusMax} km.`;
  }
  if (input.requiredSkills) {
    const skCheck = parseAndValidateTagList(
      input.requiredSkills,
      "skills",
      VALIDATION_LIMITS.maxSkills,
      VALIDATION_LIMITS.maxSkillLen
    );
    if (skCheck.error) errors.skills = skCheck.error;
  }
  return buildResult(errors);
}

export function validateBulkCommunicationForm(input: {
  subject: string;
  body: string;
  channels: string[];
}): ValidationResult {
  const errors: Record<string, string> = {};
  const subject = normalizeText(input.subject);
  if (subject.length < VALIDATION_LIMITS.bulkSubjectMin || subject.length > VALIDATION_LIMITS.bulkSubjectMax) {
    errors.subject = `Subject must be ${VALIDATION_LIMITS.bulkSubjectMin} to ${VALIDATION_LIMITS.bulkSubjectMax} characters.`;
  }
  const body = normalizeText(input.body);
  if (body.length < VALIDATION_LIMITS.bulkBodyMin || body.length > VALIDATION_LIMITS.bulkBodyMax) {
    errors.body = `Message body must be ${VALIDATION_LIMITS.bulkBodyMin} to ${VALIDATION_LIMITS.bulkBodyMax} characters.`;
  }
  if (!input.channels || input.channels.length === 0) {
    errors.channels = "Select at least one delivery channel.";
  }
  return buildResult(errors);
}
