import {
  announcementSchema,
  bulkCommunicationSchema,
  createAttendanceManualSchema,
  createEventSchema,
  emergencyCalloutSchema,
  feedbackSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
  shiftSchema,
  zodToValidationResult,
  type ValidationResult
} from "./schemas.ts";

export {
  announcementSchema,
  attendanceManualSchema,
  bulkCommunicationSchema,
  createAttendanceManualSchema,
  createEventSchema,
  DEFAULT_MAX_UPLOAD_BYTES,
  DEFAULT_UPLOAD_EXTENSIONS,
  DEFAULT_UPLOAD_MIME_TYPES,
  EMAIL_REGEX,
  EMERGENCY_RELATIONS,
  emergencyCalloutSchema,
  eventCreateSchema,
  eventUpdateSchema,
  feedbackSchema,
  INDIAN_PINCODE_REGEX,
  LANGUAGE_OPTIONS,
  loginSchema,
  normalizeText,
  parseAndValidateTagList,
  PHONE_ALLOWED_REGEX,
  profileSchema,
  QR_PIN_REGEX,
  qrLoginSchema,
  registerSchema,
  resetPasswordSchema,
  sanitizeText,
  shiftSchema,
  SUGGESTED_SKILLS,
  validateAddress,
  validateCity,
  validateEmail,
  validateEmergencyName,
  validateEmergencyRelation,
  validateFullName,
  validatePassword,
  validatePhone,
  validatePincode,
  validateQrPin,
  validateSingleScriptName,
  validateUploadFile,
  VALIDATION_LIMITS,
  zodToValidationResult,
  type EmergencyRelation,
  type ValidationResult
} from "./schemas.ts";

export function validateRegisterForm(input: {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  city: string;
  pincode: string;
  address: string;
  house_building?: string;
  street?: string;
  area?: string;
  landmark?: string;
  state?: string;
  skills?: string[];
  languages?: string[];
  emergencyName?: string;
  emergencyRelation?: string;
  emergencyPhone: string;
  acceptedTerms?: boolean;
}): ValidationResult {
  return zodToValidationResult(registerSchema, input);
}

export function validateProfileForm(input: {
  fullName: string;
  phone: string;
  city: string;
  pincode: string;
  address: string;
  house_building?: string;
  street?: string;
  area?: string;
  landmark?: string;
  state?: string;
  skills: string[];
  languages: string[];
  alertRadiusKm: number;
  emergencyName?: string;
  emergencyRelation?: string;
  emergencyPhone: string;
}): ValidationResult {
  return zodToValidationResult(profileSchema, input);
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
  return zodToValidationResult(createAttendanceManualSchema(nowMs), input);
}

export function validateResetPasswordForm(token: string, newPassword: string): ValidationResult {
  return zodToValidationResult(resetPasswordSchema, { token, newPassword });
}

export function validateEventForm(
  input: {
    title: string;
    description: string;
    cause: string;
    address: string;
    city: string;
    pincode: string;
    house_building?: string;
    street?: string;
    area?: string;
    landmark?: string;
    state?: string;
    startAt: string;
    endAt: string;
    volunteersNeeded: number;
    requiredSkills?: string[];
    status?: "draft" | "open" | "full" | "completed" | "cancelled";
  },
  options?: { allowPastStart?: boolean; nowMs?: number }
): ValidationResult {
  return zodToValidationResult(createEventSchema(options), input);
}

export function validateShiftForm(input: {
  title: string;
  startAt: string;
  endAt: string;
  capacity: number;
  description?: string;
  requiredSkills?: string[];
  status?: "open" | "closed";
}): ValidationResult {
  return zodToValidationResult(shiftSchema, input);
}

export function validateAnnouncementForm(input: {
  title: string;
  body: string;
  scope: "global" | "event";
  eventId: string;
}): ValidationResult {
  return zodToValidationResult(announcementSchema, input);
}

export function validateEmergencyCalloutForm(input: {
  title: string;
  message: string;
  urgency: string;
  city?: string;
  radiusKm: number;
  requiredSkills?: string[];
}): ValidationResult {
  return zodToValidationResult(emergencyCalloutSchema, input);
}

export function validateBulkCommunicationForm(input: {
  subject: string;
  body: string;
  channels: string[];
}): ValidationResult {
  return zodToValidationResult(bulkCommunicationSchema, input);
}

export function validateFeedbackForm(input: {
  rating: number;
  organizationRating: number;
  safetyRating: number;
  comment: string;
  anonymous?: boolean;
}): ValidationResult {
  return zodToValidationResult(feedbackSchema, {
    ...input,
    anonymous: Boolean(input.anonymous)
  });
}
