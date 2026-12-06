export const VALIDATION_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 120,
  passwordMin: 8,
  passwordMax: 128,
  pinMin: 6,
  pinMax: 12,
  cityMin: 2,
  cityMax: 80,
  addressMin: 3,
  addressMax: 240,
  bioMax: 500,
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
  maxListItems: 25,
  maxListItemLen: 50
} as const;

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

export function validateFullName(value: string): string | null {
  const cleaned = (value || "").trim();
  if (cleaned.length < VALIDATION_LIMITS.fullNameMin) {
    return `Full name must be at least ${VALIDATION_LIMITS.fullNameMin} characters.`;
  }
  if (cleaned.length > VALIDATION_LIMITS.fullNameMax) {
    return `Full name must be at most ${VALIDATION_LIMITS.fullNameMax} characters.`;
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

export function validatePincode(value: string): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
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
    const item = (raw || "").trim();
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

  const cityClean = (input.city || "").trim();
  if (cityClean && (cityClean.length < VALIDATION_LIMITS.cityMin || cityClean.length > VALIDATION_LIMITS.cityMax)) {
    errors.city = `City must be ${VALIDATION_LIMITS.cityMin} to ${VALIDATION_LIMITS.cityMax} characters.`;
  }

  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

  if ((input.address || "").trim().length > VALIDATION_LIMITS.addressMax) {
    errors.address = `Address must be at most ${VALIDATION_LIMITS.addressMax} characters.`;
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
  emergencyPhone: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const nameErr = validateFullName(input.fullName);
  if (nameErr) errors.fullName = nameErr;

  const phoneErr = validatePhone(input.phone, "Phone");
  if (phoneErr) errors.phone = phoneErr;

  const cityClean = (input.city || "").trim();
  if (cityClean && (cityClean.length < VALIDATION_LIMITS.cityMin || cityClean.length > VALIDATION_LIMITS.cityMax)) {
    errors.city = `City must be ${VALIDATION_LIMITS.cityMin} to ${VALIDATION_LIMITS.cityMax} characters.`;
  }

  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

  if ((input.address || "").trim().length > VALIDATION_LIMITS.addressMax) {
    errors.address = `Address must be at most ${VALIDATION_LIMITS.addressMax} characters.`;
  }

  const skillCheck = parseAndValidateTagList(input.skills, "skills");
  if (skillCheck.error) errors.skills = skillCheck.error;

  const langCheck = parseAndValidateTagList(input.languages, "languages", 15, 20);
  if (langCheck.error) errors.languages = langCheck.error;

  if (!Number.isFinite(input.alertRadiusKm) || input.alertRadiusKm < 5 || input.alertRadiusKm > 100) {
    errors.alertRadiusKm = "Alert radius must be between 5 and 100 km.";
  }

  const emPhoneErr = validatePhone(input.emergencyPhone, "Emergency phone");
  if (emPhoneErr) errors.emergencyPhone = emPhoneErr;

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
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = (input.title || "").trim();
  if (title.length < VALIDATION_LIMITS.eventTitleMin || title.length > VALIDATION_LIMITS.eventTitleMax) {
    errors.title = `Event title must be ${VALIDATION_LIMITS.eventTitleMin} to ${VALIDATION_LIMITS.eventTitleMax} characters.`;
  }
  const desc = (input.description || "").trim();
  if (desc.length < VALIDATION_LIMITS.eventDescMin || desc.length > VALIDATION_LIMITS.eventDescMax) {
    errors.description = `Event description must be ${VALIDATION_LIMITS.eventDescMin} to ${VALIDATION_LIMITS.eventDescMax} characters.`;
  }
  const cause = (input.cause || "").trim();
  if (cause.length < VALIDATION_LIMITS.causeMin || cause.length > VALIDATION_LIMITS.causeMax) {
    errors.cause = `Cause must be ${VALIDATION_LIMITS.causeMin} to ${VALIDATION_LIMITS.causeMax} characters.`;
  }
  const addr = (input.address || "").trim();
  if (addr.length < VALIDATION_LIMITS.addressMin || addr.length > VALIDATION_LIMITS.addressMax) {
    errors.address = `Address must be ${VALIDATION_LIMITS.addressMin} to ${VALIDATION_LIMITS.addressMax} characters.`;
  }
  const city = (input.city || "").trim();
  if (city.length < VALIDATION_LIMITS.cityMin || city.length > VALIDATION_LIMITS.cityMax) {
    errors.city = `City must be ${VALIDATION_LIMITS.cityMin} to ${VALIDATION_LIMITS.cityMax} characters.`;
  }
  const pinErr = validatePincode(input.pincode);
  if (pinErr) errors.pincode = pinErr;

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
  const title = (input.title || "").trim();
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
  const title = (input.title || "").trim();
  if (title.length < VALIDATION_LIMITS.announcementTitleMin || title.length > VALIDATION_LIMITS.announcementTitleMax) {
    errors.title = `Announcement title must be ${VALIDATION_LIMITS.announcementTitleMin} to ${VALIDATION_LIMITS.announcementTitleMax} characters.`;
  }
  const body = (input.body || "").trim();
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
  radiusKm: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const title = (input.title || "").trim();
  if (title.length < VALIDATION_LIMITS.calloutTitleMin || title.length > VALIDATION_LIMITS.calloutTitleMax) {
    errors.title = `Call-out title must be ${VALIDATION_LIMITS.calloutTitleMin} to ${VALIDATION_LIMITS.calloutTitleMax} characters.`;
  }
  const message = (input.message || "").trim();
  if (message.length < VALIDATION_LIMITS.calloutMessageMin || message.length > VALIDATION_LIMITS.calloutMessageMax) {
    errors.message = `Call-out message must be ${VALIDATION_LIMITS.calloutMessageMin} to ${VALIDATION_LIMITS.calloutMessageMax} characters.`;
  }
  if (input.urgency !== "high" && input.urgency !== "critical") {
    errors.urgency = "Urgency must be high or critical.";
  }
  if (
    !Number.isFinite(input.radiusKm) ||
    input.radiusKm < VALIDATION_LIMITS.calloutRadiusMin ||
    input.radiusKm > VALIDATION_LIMITS.calloutRadiusMax
  ) {
    errors.radiusKm = `Radius must be between ${VALIDATION_LIMITS.calloutRadiusMin} and ${VALIDATION_LIMITS.calloutRadiusMax} km.`;
  }
  return buildResult(errors);
}

export function validateBulkCommunicationForm(input: {
  subject: string;
  body: string;
  channels: string[];
}): ValidationResult {
  const errors: Record<string, string> = {};
  const subject = (input.subject || "").trim();
  if (subject.length < VALIDATION_LIMITS.bulkSubjectMin || subject.length > VALIDATION_LIMITS.bulkSubjectMax) {
    errors.subject = `Subject must be ${VALIDATION_LIMITS.bulkSubjectMin} to ${VALIDATION_LIMITS.bulkSubjectMax} characters.`;
  }
  const body = (input.body || "").trim();
  if (body.length < VALIDATION_LIMITS.bulkBodyMin || body.length > VALIDATION_LIMITS.bulkBodyMax) {
    errors.body = `Message body must be ${VALIDATION_LIMITS.bulkBodyMin} to ${VALIDATION_LIMITS.bulkBodyMax} characters.`;
  }
  if (!input.channels || input.channels.length === 0) {
    errors.channels = "Select at least one delivery channel.";
  }
  return buildResult(errors);
}
