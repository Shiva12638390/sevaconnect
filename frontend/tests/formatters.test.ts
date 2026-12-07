import assert from "node:assert/strict";
import test from "node:test";
import {
  formatCountLabel,
  formatDistanceKm,
  formatIndianDate,
  formatIndianDateTime,
  formatIndianNumber,
  formatIndianTime,
  formatIndianTimeRange,
  formatIndianWeekdayDate,
  pluralize
} from "../src/lib/formatters.ts";

test("formats valid UTC ISO timestamps in Asia/Kolkata en-IN format", () => {
  const iso = "2026-12-15T04:30:00.000Z"; // 10:00 am IST
  assert.equal(formatIndianDate(iso), "15 Dec 2026");
  assert.match(formatIndianTime(iso), /10:00\s?(am|AM)/);
  assert.match(formatIndianDateTime(iso), /15 Dec 2026,\s*10:00\s?(am|AM)/);
  assert.match(formatIndianWeekdayDate(iso), /Tue,\s*15 Dec/);
});

test("formats same-day and multi-day Indian time ranges cleanly", () => {
  const startSame = "2026-12-15T04:30:00.000Z"; // 10:00 am IST
  const endSame = "2026-12-15T08:00:00.000Z";   // 1:30 pm IST
  const sameRange = formatIndianTimeRange(startSame, endSame);
  assert.match(sameRange, /^15 Dec 2026, 10:00\s?(am|AM) – 1:30\s?(pm|PM)$/);

  const endNext = "2026-12-16T08:00:00.000Z";
  const multiRange = formatIndianTimeRange(startSame, endNext);
  assert.match(multiRange, /15 Dec 2026,.*16 Dec 2026/);
});

test("handles invalid or null dates gracefully without throwing", () => {
  assert.equal(formatIndianDate(null), "—");
  assert.equal(formatIndianDate(""), "—");
  assert.equal(formatIndianDate("not-a-date"), "—");
  assert.equal(formatIndianDateTime(undefined), "—");
  assert.equal(formatIndianTimeRange(null, null), "—");
});

test("formats numbers with Indian digit grouping and distances", () => {
  assert.equal(formatIndianNumber(125000), "1,25,000");
  assert.equal(formatIndianNumber(42.5, 1), "42.5");
  assert.equal(formatDistanceKm(0.45), "450 m");
  assert.equal(formatDistanceKm(3.42), "3.4 km");
  assert.equal(formatDistanceKm(null), "—");
  assert.equal(pluralize(1, "event"), "event");
  assert.equal(pluralize(0, "event"), "events");
  assert.equal(pluralize(2, "event"), "events");
  assert.equal(formatCountLabel(1, "event completed", "events completed"), "1 event completed");
  assert.equal(formatCountLabel(5, "event completed", "events completed"), "5 events completed");
});
