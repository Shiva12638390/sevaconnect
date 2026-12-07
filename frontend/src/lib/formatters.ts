const INDIA_LOCALE = "en-IN";
const INDIA_TIMEZONE = "Asia/Kolkata";

function parseValidDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatIndianDate(
  value: string | number | Date | null | undefined,
  timeZone: string = INDIA_TIMEZONE
): string {
  const date = parseValidDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(INDIA_LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone
  }).format(date);
}

export function formatIndianWeekdayDate(
  value: string | number | Date | null | undefined,
  timeZone: string = INDIA_TIMEZONE
): string {
  const date = parseValidDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(INDIA_LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone
  }).format(date);
}

export function formatIndianTime(
  value: string | number | Date | null | undefined,
  timeZone: string = INDIA_TIMEZONE
): string {
  const date = parseValidDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(INDIA_LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone
  }).format(date);
}

export function formatIndianDateTime(
  value: string | number | Date | null | undefined,
  timeZone: string = INDIA_TIMEZONE
): string {
  const date = parseValidDate(value);
  if (!date) return "—";
  return `${formatIndianDate(date, timeZone)}, ${formatIndianTime(date, timeZone)}`;
}

export function formatIndianTimeRange(
  start: string | number | Date | null | undefined,
  end: string | number | Date | null | undefined,
  timeZone: string = INDIA_TIMEZONE
): string {
  const startDate = parseValidDate(start);
  const endDate = parseValidDate(end);
  if (!startDate && !endDate) return "—";
  if (!startDate) return formatIndianDateTime(endDate, timeZone);
  if (!endDate) return formatIndianDateTime(startDate, timeZone);

  const sameDay = formatIndianDate(startDate, timeZone) === formatIndianDate(endDate, timeZone);
  if (sameDay) {
    return `${formatIndianDate(startDate, timeZone)}, ${formatIndianTime(startDate, timeZone)} – ${formatIndianTime(endDate, timeZone)}`;
  }
  return `${formatIndianDateTime(startDate, timeZone)} – ${formatIndianDateTime(endDate, timeZone)}`;
}

export function formatIndianNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat(INDIA_LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(value);
}

export function formatDistanceKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km)) return "—";
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export function formatCountLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatIndianNumber(count)} ${pluralize(count, singular, plural)}`;
}
