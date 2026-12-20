import assert from "node:assert/strict";
import test from "node:test";
import {
  eventCreateSchema,
  eventUpdateSchema,
  feedbackSchema,
  loginSchema,
  qrLoginSchema,
  sanitizeText,
  validateAnnouncementForm,
  validateBulkCommunicationForm,
  validateEmergencyCalloutForm,
  validateEmergencyName,
  validateEmergencyRelation,
  validateEventForm,
  validateFullName,
  validateManualHoursRequestForm,
  validatePassword,
  validatePhone,
  validatePincode,
  validateProfileForm,
  validateQrPin,
  validateRegisterForm,
  validateShiftForm,
  validateUploadFile,
  VALIDATION_LIMITS
} from "../src/lib/validation.ts";

test("validates Indian pincodes, phones, passwords, and QR PINs consistently with backend", () => {
  assert.equal(validatePincode("110001"), null);
  assert.equal(validatePincode(""), null);
  assert.ok(validatePincode("010001"));
  assert.ok(validatePincode("11001"));
  assert.ok(validatePincode("5600A1"));

  assert.equal(validatePhone("+91-9811000001"), null);
  assert.equal(validatePhone("9811000001"), null);
  assert.ok(validatePhone("12345"));
  assert.ok(validatePhone("98110abc12"));

  assert.equal(validatePassword("StrongPass1"), null);
  assert.ok(validatePassword(" StrongPass1 "));
  assert.ok(validatePassword("onlyletters"));
  assert.ok(validatePassword("12345678"));
  assert.ok(validatePassword("Short1"));

  assert.equal(validateQrPin("123456"), null);
  assert.ok(validateQrPin("12345"));
  assert.ok(validateQrPin("12ab56"));
});

test("rejects whitespace-only and oversized inputs on register and profile forms", () => {
  const badReg = validateRegisterForm({
    fullName: "   ",
    email: "invalid-email",
    password: "weak",
    phone: "999",
    city: "A",
    pincode: "012345",
    address: "x".repeat(250),
    emergencyPhone: "bad"
  });
  assert.equal(badReg.valid, false);
  assert.ok(badReg.errors.fullName);
  assert.ok(badReg.errors.email);
  assert.ok(badReg.errors.password);
  assert.ok(badReg.errors.phone);
  assert.ok(badReg.errors.city);
  assert.ok(badReg.errors.pincode);
  assert.ok(badReg.errors.address);
  assert.ok(badReg.errors.emergencyPhone);

  const unicodeProf = validateProfileForm({
    fullName: "प्रिया शर्मा",
    phone: "+91-9810010002",
    city: "New Delhi",
    pincode: "110016",
    address: "Block 2, Hauz Khas",
    skills: ["teaching", "first_aid"],
    languages: ["en", "hi"],
    alertRadiusKm: 25,
    emergencyName: "José María D'Souza-Rao",
    emergencyRelation: "Parent",
    emergencyPhone: "+91-9810010009"
  });
  assert.equal(unicodeProf.valid, true);

  // Reject lookalike IPA/Cyrillic/Greek, mixed scripts, wrong relation, and oversized values
  assert.ok(validateFullName("MR-ʂʜιναsнαηкαr"));
  assert.ok(validateFullName("प्रिया Sharma"));
  assert.ok(validateFullName("रोहन गुप्ता (Rohan Gupta)"));
  assert.ok(validateFullName("X".repeat(61)));
  assert.equal(validateFullName("X".repeat(60)), null);
  assert.equal(validateFullName("ಅನನ್ಯಾ ರಾವ್"), null);
  assert.equal(validateFullName("கார்த்திக்"), null);
  assert.equal(validateFullName("రాహుల్"), null);
  assert.ok(validateEmergencyName("MR-ʂʜιναsнαηкαr"));
  assert.equal(validateEmergencyRelation("Sibling"), null);
  assert.ok(validateEmergencyRelation("Cousin"));

  const now = Date.now();
  const futureHours = validateManualHoursRequestForm(
    {
      eventId: "ev1",
      checkIn: new Date(now + 3600_000).toISOString(),
      checkOut: new Date(now + 7200_000).toISOString(),
      notes: "Future log"
    },
    now
  );
  assert.equal(futureHours.valid, false);
  assert.ok(futureHours.errors.checkIn);
  assert.ok(futureHours.errors.checkOut);

  const tooLongHours = validateManualHoursRequestForm(
    {
      eventId: "ev1",
      checkIn: new Date(now - 60 * 3600_000).toISOString(),
      checkOut: new Date(now - 1 * 3600_000).toISOString(),
      notes: "y".repeat(501)
    },
    now
  );
  assert.equal(tooLongHours.valid, false);
  assert.ok(tooLongHours.errors.checkOut);
  assert.ok(tooLongHours.errors.notes);
});

test("enforces schedule order and limits for events, shifts, announcements, and callouts", () => {
  const badEvent = validateEventForm({
    title: "   ",
    description: "short",
    cause: "E",
    address: "ab",
    city: "X",
    pincode: "999",
    startAt: "2026-12-20T12:00:00Z",
    endAt: "2026-12-20T10:00:00Z",
    volunteersNeeded: 0
  });
  assert.equal(badEvent.valid, false);
  assert.ok(badEvent.errors.title);
  assert.ok(badEvent.errors.description);
  assert.ok(badEvent.errors.schedule);
  assert.ok(badEvent.errors.volunteersNeeded);

  const badShift = validateShiftForm({
    title: " ",
    startAt: "2026-12-20T12:00:00Z",
    endAt: "2026-12-20T12:00:00Z",
    capacity: 1001
  });
  assert.equal(badShift.valid, false);
  assert.ok(badShift.errors.title);
  assert.ok(badShift.errors.schedule);
  assert.ok(badShift.errors.capacity);

  const badAnn = validateAnnouncementForm({
    title: "Ok Title",
    body: "Body is valid",
    scope: "event",
    eventId: "   "
  });
  assert.equal(badAnn.valid, false);
  assert.ok(badAnn.errors.eventId);

  const badCallout = validateEmergencyCalloutForm({
    title: "Valid Alert",
    message: "Valid instructions here",
    urgency: "medium",
    radiusKm: 200
  });
  assert.equal(badCallout.valid, false);
  assert.ok(badCallout.errors.urgency);
  assert.ok(badCallout.errors.radiusKm);

  const badBulk = validateBulkCommunicationForm({
    subject: "Hi",
    body: "Ok",
    channels: []
  });
  assert.equal(badBulk.valid, false);
  assert.ok(badBulk.errors.subject);
  assert.ok(badBulk.errors.body);
  assert.ok(badBulk.errors.channels);

  const noConsent = validateRegisterForm({
    fullName: "Aarav Desai",
    email: "aarav@example.org",
    password: "StrongPass1",
    phone: "+91-9811000010",
    city: "New Delhi",
    pincode: "110001",
    address: "10 Tolstoy Marg",
    emergencyPhone: "",
    acceptedTerms: false
  });
  assert.equal(noConsent.valid, false);
  assert.ok(noConsent.errors.acceptedTerms);
});

test("enforces Issue #1 event limits (100/1000/10000), addressMax=200, and past-date rejection", () => {
  assert.equal(VALIDATION_LIMITS.fullNameMax, 60);
  assert.equal(VALIDATION_LIMITS.eventTitleMax, 100);
  assert.equal(VALIDATION_LIMITS.eventDescMax, 1000);
  assert.equal(VALIDATION_LIMITS.addressMax, 200);
  assert.equal(VALIDATION_LIMITS.volunteersNeededMax, 10000);

  const now = new Date("2026-12-15T10:00:00.000Z").getTime();
  const futureStart = new Date(now + 2 * 3600_000).toISOString();
  const futureEnd = new Date(now + 5 * 3600_000).toISOString();

  const validBoundary = validateEventForm(
    {
      title: "T".repeat(100),
      description: "D".repeat(1000),
      cause: "Education",
      address: "A".repeat(200),
      city: "Bengaluru",
      pincode: "560001",
      startAt: futureStart,
      endAt: futureEnd,
      volunteersNeeded: 10000
    },
    { nowMs: now }
  );
  assert.equal(validBoundary.valid, true);

  const oversized = validateEventForm(
    {
      title: "T".repeat(101),
      description: "D".repeat(1001),
      cause: "Education",
      address: "A".repeat(201),
      city: "Bengaluru",
      pincode: "560001",
      startAt: futureStart,
      endAt: futureEnd,
      volunteersNeeded: 10001
    },
    { nowMs: now }
  );
  assert.equal(oversized.valid, false);
  assert.ok(oversized.errors.title);
  assert.ok(oversized.errors.description);
  assert.ok(oversized.errors.address);
  assert.ok(oversized.errors.volunteersNeeded);

  // Reject past startAt (> 5 min before now) on new events, allow on edits
  const pastStart = new Date(now - 10 * 60_000).toISOString();
  const pastEvent = validateEventForm(
    {
      title: "Community Cleanup",
      description: "Neighborhood waste collection and sorting drive.",
      cause: "Environment",
      address: "12 MG Road, Indiranagar",
      city: "Bengaluru",
      pincode: "560038",
      startAt: pastStart,
      endAt: futureEnd,
      volunteersNeeded: 25
    },
    { nowMs: now }
  );
  assert.equal(pastEvent.valid, false);
  assert.ok(pastEvent.errors.schedule);

  const editPastEvent = validateEventForm(
    {
      title: "Community Cleanup",
      description: "Neighborhood waste collection and sorting drive.",
      cause: "Environment",
      address: "12 MG Road, Indiranagar",
      city: "Bengaluru",
      pincode: "560038",
      startAt: pastStart,
      endAt: futureEnd,
      volunteersNeeded: 25
    },
    { allowPastStart: true, nowMs: now }
  );
  assert.equal(editPastEvent.valid, true);
  assert.equal(
    eventUpdateSchema.safeParse({
      title: "Community Cleanup",
      description: "Neighborhood waste collection and sorting drive.",
      cause: "Environment",
      address: "12 MG Road",
      city: "Bengaluru",
      pincode: "560038",
      startAt: "2025-01-01T09:00:00.000Z",
      endAt: "2025-01-01T12:00:00.000Z",
      volunteersNeeded: 25
    }).success,
    true
  );
  assert.equal(eventCreateSchema.safeParse({
    title: "Past",
    description: "Valid description text",
    cause: "Environment",
    address: "12 MG Road",
    city: "Bengaluru",
    pincode: "560038",
    startAt: "2020-01-01T09:00:00.000Z",
    endAt: "2020-01-01T12:00:00.000Z",
    volunteersNeeded: 5
  }).success, false);
});

test("sanitizes XSS payloads, validates upload files, and validates auth/feedback schemas", () => {
  assert.equal(
    sanitizeText("  <script>alert(1)</script>Hello <b>World</b>\u0007 javascript:evil()  "),
    "Hello World evil()"
  );
  assert.equal(
    sanitizeText("data:text/html,<img src=x onerror=alert(1)>Safe"),
    ",Safe"
  );

  assert.equal(
    validateUploadFile({ name: "cover.png", type: "image/png", size: 1024 * 500 }),
    null
  );
  assert.ok(validateUploadFile({ name: "huge.jpg", type: "image/jpeg", size: 6 * 1024 * 1024 }));
  assert.ok(validateUploadFile({ name: "evil.svg", type: "image/svg+xml", size: 200 }));
  assert.ok(validateUploadFile({ name: "empty.pdf", type: "application/pdf", size: 0 }));

  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success, true);
  assert.equal(loginSchema.safeParse({ email: "bad", password: "" }).success, false);
  assert.equal(qrLoginSchema.safeParse({ qrToken: "tok", qrPin: "123456" }).success, true);
  assert.equal(qrLoginSchema.safeParse({ qrToken: "", qrPin: "12" }).success, false);
  assert.equal(
    feedbackSchema.safeParse({
      rating: 5,
      organizationRating: 4,
      safetyRating: 5,
      comment: "<b>Great</b> event",
      anonymous: false
    }).success,
    true
  );
});
