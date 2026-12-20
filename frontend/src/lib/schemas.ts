import { z } from "zod";

export const VALIDATION_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 60,
  passwordMin: 8,
  passwordMax: 128,
  pinMin: 6,
  pinMax: 12,
  cityMin: 2,
  cityMax: 40,
  addressMin: 3,
  addressMax: 200,
  houseBuildingMax: 80,
  streetMax: 100,
  areaMax: 100,
  landmarkMax: 100,
  stateMax: 60,
  bioMax: 500,
  manualNotesMax: 500,
  manualDurationMaxHours: 48,
  eventTitleMin: 3,
  eventTitleMax: 100,
  eventDescMin: 10,
  eventDescMax: 1000,
  volunteersNeededMin: 1,
  volunteersNeededMax: 10000,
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
  feedbackCommentMax: 1000,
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

export const DEFAULT_UPLOAD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
] as const;
export const DEFAULT_UPLOAD_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"] as const;
export const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  firstError: string;
}

/**
 * Normalizes Unicode compatibility forms and collapses whitespace.
 */
export function normalizeText(value: string): string {
  return (value || "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

/**
 * Strips script blocks, HTML tags, dangerous URI schemes, and ASCII control characters.
 */
export function sanitizeText(value: string): string {
  return (value || "")
    .normalize("NFKC")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectAllowedScript(ch: string): string | null {
  const cp = ch.codePointAt(0);
  if (cp === undefined) return null;
  if (!/[\p{L}\p{M}]/u.test(ch)) return null;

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
  const cleaned = sanitizeText(value).replace(/\u2019/g, "'");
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
  const cleaned = sanitizeText(value);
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
  const cleaned = sanitizeText(value);
  if (!cleaned) {
    return options?.required
      ? `Address must be ${VALIDATION_LIMITS.addressMin} to ${VALIDATION_LIMITS.addressMax} characters.`
      : null;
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
    return options?.required
      ? "Pincode must be a valid 6-digit Indian postal code (e.g. 110001)."
      : null;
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
    const item = sanitizeText(raw || "");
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

/**
 * Validates an uploaded image or document file by MIME type, extension, and byte size.
 */
export function validateUploadFile(
  file: { name: string; type?: string | null; size: number } | null | undefined,
  options?: {
    maxBytes?: number;
    allowedTypes?: readonly string[];
    allowedExtensions?: readonly string[];
    label?: string;
  }
): string | null {
  const label = options?.label || "File";
  if (!file) return `${label} is required.`;
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return `${label} cannot be empty.`;
  }
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(maxBytes % (1024 * 1024) === 0 ? 0 : 1);
    return `${label} must be ${maxMb} MB or smaller.`;
  }

  const allowedTypes = options?.allowedTypes ?? DEFAULT_UPLOAD_MIME_TYPES;
  const allowedExts = options?.allowedExtensions ?? DEFAULT_UPLOAD_EXTENSIONS;
  const mime = (file.type || "").trim().toLowerCase();
  const extMatch = (file.name || "").trim().toLowerCase().match(/\.[a-z0-9]+$/);
  const ext = extMatch ? extMatch[0] : "";

  const mimeOk = mime ? allowedTypes.some((t) => t.toLowerCase() === mime) : false;
  const extOk = ext ? allowedExts.some((e) => e.toLowerCase() === ext) : false;

  if (!mimeOk && !(mime === "" && extOk)) {
    return `${label} type is not supported. Allowed: ${allowedExts.join(", ")}.`;
  }
  if (mimeOk && ext && !extOk) {
    return `${label} extension ${ext} does not match an allowed file format.`;
  }
  return null;
}

function addStringCheckIssue(
  ctx: z.RefinementCtx,
  path: string,
  message: string | null
): void {
  if (message) {
    ctx.addIssue({
      code: "custom",
      path: [path],
      message
    });
  }
}

function optionalSanitizedField(maxLen: number, label: string) {
  return z
    .string()
    .optional()
    .transform((v) => (v === undefined ? undefined : sanitizeText(v)))
    .superRefine((v, ctx) => {
      if (v && v.length > maxLen) {
        ctx.addIssue({
          code: "custom",
          message: `${label} must be at most ${maxLen} characters.`
        });
      }
    });
}

export const loginSchema = z.object({
  email: z.string().superRefine((v, ctx) => {
    const err = validateEmail(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  }),
  password: z.string().min(1, "Password is required.")
});

export const qrLoginSchema = z.object({
  qrToken: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, "Scan or paste your volunteer QR code first."),
  qrPin: z.string().superRefine((v, ctx) => {
    const err = validateQrPin(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  })
});

export const resetPasswordSchema = z.object({
  token: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 16 && v.length <= 256, "Reset token must be 16 to 256 characters."),
  newPassword: z.string().superRefine((v, ctx) => {
    const err = validatePassword(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  })
});

export const registerSchema = z
  .object({
    fullName: z.string(),
    email: z.string(),
    password: z.string(),
    phone: z.string(),
    city: z.string(),
    pincode: z.string(),
    address: z.string(),
    house_building: optionalSanitizedField(VALIDATION_LIMITS.houseBuildingMax, "House / building"),
    street: optionalSanitizedField(VALIDATION_LIMITS.streetMax, "Street"),
    area: optionalSanitizedField(VALIDATION_LIMITS.areaMax, "Area"),
    landmark: optionalSanitizedField(VALIDATION_LIMITS.landmarkMax, "Landmark"),
    state: optionalSanitizedField(VALIDATION_LIMITS.stateMax, "State"),
    skills: z.array(z.string()).optional(),
    languages: z.array(z.string()).optional(),
    emergencyName: z.string().optional(),
    emergencyRelation: z.string().optional(),
    emergencyPhone: z.string(),
    acceptedTerms: z.boolean().optional()
  })
  .superRefine((input, ctx) => {
    addStringCheckIssue(ctx, "fullName", validateFullName(input.fullName));
    addStringCheckIssue(ctx, "email", validateEmail(input.email));
    addStringCheckIssue(ctx, "password", validatePassword(input.password));
    addStringCheckIssue(ctx, "phone", validatePhone(input.phone, "Phone"));
    addStringCheckIssue(ctx, "city", validateCity(input.city));
    addStringCheckIssue(ctx, "pincode", validatePincode(input.pincode));
    addStringCheckIssue(ctx, "address", validateAddress(input.address));
    if (input.skills) {
      const check = parseAndValidateTagList(
        input.skills,
        "skills",
        VALIDATION_LIMITS.maxSkills,
        VALIDATION_LIMITS.maxSkillLen
      );
      addStringCheckIssue(ctx, "skills", check.error);
    }
    if (input.languages) {
      const check = parseAndValidateTagList(
        input.languages,
        "languages",
        VALIDATION_LIMITS.maxLanguages,
        VALIDATION_LIMITS.maxLanguageLen
      );
      addStringCheckIssue(ctx, "languages", check.error);
    }
    if (input.emergencyName !== undefined) {
      addStringCheckIssue(ctx, "emergencyName", validateEmergencyName(input.emergencyName));
    }
    if (input.emergencyRelation !== undefined) {
      addStringCheckIssue(ctx, "emergencyRelation", validateEmergencyRelation(input.emergencyRelation));
    }
    addStringCheckIssue(ctx, "emergencyPhone", validatePhone(input.emergencyPhone, "Emergency phone"));
    if (input.acceptedTerms === false) {
      addStringCheckIssue(
        ctx,
        "acceptedTerms",
        "You must agree to the Privacy Policy and Terms of Service."
      );
    }
  });

export const profileSchema = z
  .object({
    fullName: z.string(),
    phone: z.string(),
    city: z.string(),
    pincode: z.string(),
    address: z.string(),
    house_building: optionalSanitizedField(VALIDATION_LIMITS.houseBuildingMax, "House / building"),
    street: optionalSanitizedField(VALIDATION_LIMITS.streetMax, "Street"),
    area: optionalSanitizedField(VALIDATION_LIMITS.areaMax, "Area"),
    landmark: optionalSanitizedField(VALIDATION_LIMITS.landmarkMax, "Landmark"),
    state: optionalSanitizedField(VALIDATION_LIMITS.stateMax, "State"),
    skills: z.array(z.string()),
    languages: z.array(z.string()),
    alertRadiusKm: z.number(),
    emergencyName: z.string().optional(),
    emergencyRelation: z.string().optional(),
    emergencyPhone: z.string()
  })
  .superRefine((input, ctx) => {
    addStringCheckIssue(ctx, "fullName", validateFullName(input.fullName));
    addStringCheckIssue(ctx, "phone", validatePhone(input.phone, "Phone"));
    addStringCheckIssue(ctx, "city", validateCity(input.city));
    addStringCheckIssue(ctx, "pincode", validatePincode(input.pincode));
    addStringCheckIssue(ctx, "address", validateAddress(input.address));
    const skillCheck = parseAndValidateTagList(
      input.skills,
      "skills",
      VALIDATION_LIMITS.maxSkills,
      VALIDATION_LIMITS.maxSkillLen
    );
    addStringCheckIssue(ctx, "skills", skillCheck.error);
    const langCheck = parseAndValidateTagList(
      input.languages,
      "languages",
      VALIDATION_LIMITS.maxLanguages,
      VALIDATION_LIMITS.maxLanguageLen
    );
    addStringCheckIssue(ctx, "languages", langCheck.error);
    if (!Number.isFinite(input.alertRadiusKm) || input.alertRadiusKm < 5 || input.alertRadiusKm > 100) {
      addStringCheckIssue(ctx, "alertRadiusKm", "Alert radius must be between 5 and 100 km.");
    }
    if (input.emergencyName !== undefined) {
      addStringCheckIssue(ctx, "emergencyName", validateEmergencyName(input.emergencyName));
    }
    if (input.emergencyRelation !== undefined) {
      addStringCheckIssue(ctx, "emergencyRelation", validateEmergencyRelation(input.emergencyRelation));
    }
    addStringCheckIssue(ctx, "emergencyPhone", validatePhone(input.emergencyPhone, "Emergency phone"));
  });

export function createEventSchema(options?: { allowPastStart?: boolean; nowMs?: number }) {
  const allowPastStart = Boolean(options?.allowPastStart);
  const nowMs = options?.nowMs ?? Date.now();

  return z
    .object({
      title: z.string(),
      description: z.string(),
      cause: z.string(),
      address: z.string(),
      city: z.string(),
      pincode: z.string(),
      house_building: optionalSanitizedField(VALIDATION_LIMITS.houseBuildingMax, "House / building"),
      street: optionalSanitizedField(VALIDATION_LIMITS.streetMax, "Street"),
      area: optionalSanitizedField(VALIDATION_LIMITS.areaMax, "Area"),
      landmark: optionalSanitizedField(VALIDATION_LIMITS.landmarkMax, "Landmark"),
      state: optionalSanitizedField(VALIDATION_LIMITS.stateMax, "State"),
      startAt: z.string(),
      endAt: z.string(),
      volunteersNeeded: z.number(),
      requiredSkills: z.array(z.string()).optional(),
      status: z.enum(["draft", "open", "full", "completed", "cancelled"]).optional()
    })
    .superRefine((input, ctx) => {
      const title = sanitizeText(input.title);
      if (title.length < VALIDATION_LIMITS.eventTitleMin || title.length > VALIDATION_LIMITS.eventTitleMax) {
        addStringCheckIssue(
          ctx,
          "title",
          `Event title must be ${VALIDATION_LIMITS.eventTitleMin} to ${VALIDATION_LIMITS.eventTitleMax} characters.`
        );
      }
      const desc = sanitizeText(input.description);
      if (desc.length < VALIDATION_LIMITS.eventDescMin || desc.length > VALIDATION_LIMITS.eventDescMax) {
        addStringCheckIssue(
          ctx,
          "description",
          `Event description must be ${VALIDATION_LIMITS.eventDescMin} to ${VALIDATION_LIMITS.eventDescMax} characters.`
        );
      }
      const cause = sanitizeText(input.cause);
      if (cause.length < VALIDATION_LIMITS.causeMin || cause.length > VALIDATION_LIMITS.causeMax) {
        addStringCheckIssue(
          ctx,
          "cause",
          `Cause must be ${VALIDATION_LIMITS.causeMin} to ${VALIDATION_LIMITS.causeMax} characters.`
        );
      }
      addStringCheckIssue(ctx, "address", validateAddress(input.address, { required: true }));
      addStringCheckIssue(ctx, "city", validateCity(input.city, { required: true }));
      addStringCheckIssue(ctx, "pincode", validatePincode(input.pincode));

      if (input.requiredSkills) {
        const skCheck = parseAndValidateTagList(
          input.requiredSkills,
          "skills",
          VALIDATION_LIMITS.maxSkills,
          VALIDATION_LIMITS.maxSkillLen
        );
        addStringCheckIssue(ctx, "skills", skCheck.error);
      }

      const sTime = new Date(input.startAt).getTime();
      const eTime = new Date(input.endAt).getTime();
      if (!Number.isFinite(sTime) || !Number.isFinite(eTime)) {
        addStringCheckIssue(ctx, "schedule", "Valid start and end times are required.");
      } else if (eTime <= sTime) {
        addStringCheckIssue(ctx, "schedule", "Event end time must be after start time.");
      } else if (!allowPastStart && sTime < nowMs - 5 * 60 * 1000) {
        addStringCheckIssue(ctx, "schedule", "Event start time cannot be in the past.");
      }

      if (
        !Number.isInteger(input.volunteersNeeded) ||
        input.volunteersNeeded < VALIDATION_LIMITS.volunteersNeededMin ||
        input.volunteersNeeded > VALIDATION_LIMITS.volunteersNeededMax
      ) {
        addStringCheckIssue(
          ctx,
          "volunteersNeeded",
          "Volunteers needed must be between 1 and 10,000."
        );
      }
    });
}

export const eventCreateSchema = createEventSchema({ allowPastStart: false });
export const eventUpdateSchema = createEventSchema({ allowPastStart: true });

export const shiftSchema = z
  .object({
    title: z.string(),
    startAt: z.string(),
    endAt: z.string(),
    capacity: z.number(),
    description: z.string().optional(),
    requiredSkills: z.array(z.string()).optional(),
    status: z.enum(["open", "closed"]).optional()
  })
  .superRefine((input, ctx) => {
    const title = sanitizeText(input.title);
    if (title.length < VALIDATION_LIMITS.shiftTitleMin || title.length > VALIDATION_LIMITS.shiftTitleMax) {
      addStringCheckIssue(
        ctx,
        "title",
        `Shift title must be ${VALIDATION_LIMITS.shiftTitleMin} to ${VALIDATION_LIMITS.shiftTitleMax} characters.`
      );
    }
    const sTime = new Date(input.startAt).getTime();
    const eTime = new Date(input.endAt).getTime();
    if (!Number.isFinite(sTime) || !Number.isFinite(eTime)) {
      addStringCheckIssue(ctx, "schedule", "Valid shift start and end times are required.");
    } else if (eTime <= sTime) {
      addStringCheckIssue(ctx, "schedule", "Shift end time must be after start time.");
    }
    if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 1000) {
      addStringCheckIssue(ctx, "capacity", "Shift capacity must be between 1 and 1,000.");
    }
  });

export function createAttendanceManualSchema(nowMs: number = Date.now()) {
  return z
    .object({
      eventId: z.string(),
      volunteerId: z.string().optional(),
      isStaff: z.boolean().optional(),
      checkIn: z.string(),
      checkOut: z.string(),
      notes: z.string()
    })
    .superRefine((input, ctx) => {
      if (!input.eventId) {
        addStringCheckIssue(ctx, "eventId", "Select an event.");
      }
      if (input.isStaff && !input.volunteerId) {
        addStringCheckIssue(ctx, "volunteerId", "Select a volunteer.");
      }

      const startMs = input.checkIn ? new Date(input.checkIn).getTime() : NaN;
      const endMs = input.checkOut ? new Date(input.checkOut).getTime() : NaN;

      if (!input.checkIn || !Number.isFinite(startMs)) {
        addStringCheckIssue(ctx, "checkIn", "Enter a valid check-in date and time.");
      } else if (startMs > nowMs) {
        addStringCheckIssue(ctx, "checkIn", "Check-in time cannot be in the future.");
      }

      if (!input.checkOut || !Number.isFinite(endMs)) {
        addStringCheckIssue(ctx, "checkOut", "Enter a valid check-out date and time.");
      } else if (endMs > nowMs) {
        addStringCheckIssue(ctx, "checkOut", "Check-out time cannot be in the future.");
      } else if (Number.isFinite(startMs)) {
        if (endMs <= startMs) {
          addStringCheckIssue(ctx, "checkOut", "Check-out time must be after check-in time.");
        } else if ((endMs - startMs) / 3600000 > VALIDATION_LIMITS.manualDurationMaxHours) {
          addStringCheckIssue(
            ctx,
            "checkOut",
            `A single attendance log cannot exceed ${VALIDATION_LIMITS.manualDurationMaxHours} hours.`
          );
        }
      }

      if (sanitizeText(input.notes).length > VALIDATION_LIMITS.manualNotesMax) {
        addStringCheckIssue(
          ctx,
          "notes",
          `Notes cannot exceed ${VALIDATION_LIMITS.manualNotesMax} characters.`
        );
      }
    });
}

export const attendanceManualSchema = createAttendanceManualSchema();

export const announcementSchema = z
  .object({
    title: z.string(),
    body: z.string(),
    scope: z.enum(["global", "event"]),
    eventId: z.string()
  })
  .superRefine((input, ctx) => {
    const title = sanitizeText(input.title);
    if (
      title.length < VALIDATION_LIMITS.announcementTitleMin ||
      title.length > VALIDATION_LIMITS.announcementTitleMax
    ) {
      addStringCheckIssue(
        ctx,
        "title",
        `Announcement title must be ${VALIDATION_LIMITS.announcementTitleMin} to ${VALIDATION_LIMITS.announcementTitleMax} characters.`
      );
    }
    const body = sanitizeText(input.body);
    if (
      body.length < VALIDATION_LIMITS.announcementBodyMin ||
      body.length > VALIDATION_LIMITS.announcementBodyMax
    ) {
      addStringCheckIssue(
        ctx,
        "body",
        `Announcement message must be ${VALIDATION_LIMITS.announcementBodyMin} to ${VALIDATION_LIMITS.announcementBodyMax} characters.`
      );
    }
    if (input.scope === "event" && !(input.eventId || "").trim()) {
      addStringCheckIssue(
        ctx,
        "eventId",
        "An event must be selected for event-scoped announcements."
      );
    }
  });

export const emergencyCalloutSchema = z
  .object({
    title: z.string(),
    message: z.string(),
    urgency: z.string(),
    city: z.string().optional(),
    radiusKm: z.number(),
    requiredSkills: z.array(z.string()).optional()
  })
  .superRefine((input, ctx) => {
    const title = sanitizeText(input.title);
    if (
      title.length < VALIDATION_LIMITS.calloutTitleMin ||
      title.length > VALIDATION_LIMITS.calloutTitleMax
    ) {
      addStringCheckIssue(
        ctx,
        "title",
        `Call-out title must be ${VALIDATION_LIMITS.calloutTitleMin} to ${VALIDATION_LIMITS.calloutTitleMax} characters.`
      );
    }
    const message = sanitizeText(input.message);
    if (
      message.length < VALIDATION_LIMITS.calloutMessageMin ||
      message.length > VALIDATION_LIMITS.calloutMessageMax
    ) {
      addStringCheckIssue(
        ctx,
        "message",
        `Call-out message must be ${VALIDATION_LIMITS.calloutMessageMin} to ${VALIDATION_LIMITS.calloutMessageMax} characters.`
      );
    }
    if (input.urgency !== "high" && input.urgency !== "critical") {
      addStringCheckIssue(ctx, "urgency", "Urgency must be high or critical.");
    }
    if (input.city !== undefined) {
      addStringCheckIssue(ctx, "city", validateCity(input.city));
    }
    if (
      !Number.isFinite(input.radiusKm) ||
      input.radiusKm < VALIDATION_LIMITS.calloutRadiusMin ||
      input.radiusKm > VALIDATION_LIMITS.calloutRadiusMax
    ) {
      addStringCheckIssue(
        ctx,
        "radiusKm",
        `Radius must be between ${VALIDATION_LIMITS.calloutRadiusMin} and ${VALIDATION_LIMITS.calloutRadiusMax} km.`
      );
    }
    if (input.requiredSkills) {
      const skCheck = parseAndValidateTagList(
        input.requiredSkills,
        "skills",
        VALIDATION_LIMITS.maxSkills,
        VALIDATION_LIMITS.maxSkillLen
      );
      addStringCheckIssue(ctx, "skills", skCheck.error);
    }
  });

export const bulkCommunicationSchema = z
  .object({
    subject: z.string(),
    body: z.string(),
    channels: z.array(z.string())
  })
  .superRefine((input, ctx) => {
    const subject = sanitizeText(input.subject);
    if (
      subject.length < VALIDATION_LIMITS.bulkSubjectMin ||
      subject.length > VALIDATION_LIMITS.bulkSubjectMax
    ) {
      addStringCheckIssue(
        ctx,
        "subject",
        `Subject must be ${VALIDATION_LIMITS.bulkSubjectMin} to ${VALIDATION_LIMITS.bulkSubjectMax} characters.`
      );
    }
    const body = sanitizeText(input.body);
    if (
      body.length < VALIDATION_LIMITS.bulkBodyMin ||
      body.length > VALIDATION_LIMITS.bulkBodyMax
    ) {
      addStringCheckIssue(
        ctx,
        "body",
        `Message body must be ${VALIDATION_LIMITS.bulkBodyMin} to ${VALIDATION_LIMITS.bulkBodyMax} characters.`
      );
    }
    if (!input.channels || input.channels.length === 0) {
      addStringCheckIssue(ctx, "channels", "Select at least one delivery channel.");
    }
  });

export const feedbackSchema = z
  .object({
    rating: z.number().int().min(1, "Overall rating must be 1 to 5.").max(5, "Overall rating must be 1 to 5."),
    organizationRating: z
      .number()
      .int()
      .min(1, "Organization rating must be 1 to 5.")
      .max(5, "Organization rating must be 1 to 5."),
    safetyRating: z
      .number()
      .int()
      .min(1, "Safety rating must be 1 to 5.")
      .max(5, "Safety rating must be 1 to 5."),
    comment: z
      .string()
      .transform((v) => sanitizeText(v))
      .refine(
        (v) => v.length <= VALIDATION_LIMITS.feedbackCommentMax,
        `Feedback comment must be at most ${VALIDATION_LIMITS.feedbackCommentMax} characters.`
      ),
    anonymous: z.boolean().default(false)
  });

export function zodToValidationResult<T>(schema: z.ZodType<T>, input: unknown): ValidationResult {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { valid: true, errors: {}, firstError: "" };
  }
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  const keys = Object.keys(errors);
  return {
    valid: false,
    errors,
    firstError: keys.length > 0 ? errors[keys[0]] : ""
  };
}
