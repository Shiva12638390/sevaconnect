import assert from "node:assert/strict";
import test from "node:test";
import {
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
  validateShiftForm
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
  assert.ok(validateFullName("X".repeat(51)));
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
