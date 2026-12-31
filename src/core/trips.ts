import { dayCount } from "./plan";
import type { Rows } from "./rows";

export type TripStatus = "current" | "upcoming" | "past";

export type TripFormInput = {
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  currency: string;
  meName?: string;
};

export type TripFormField =
  | "name"
  | "destination"
  | "start_date"
  | "end_date"
  | "currency"
  | "meName";

export type TripFormErrors = Partial<Record<TripFormField, string>>;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parseUtcParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
  weekday: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, weekday: d.getUTCDay() };
}

export function isIsoDate(value: string): boolean {
  return parseUtcParts(value) !== null;
}

export function localTodayIso(now: Date = new Date()): string {
  const y = String(now.getFullYear()).padStart(4, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function tripStatus(
  trip: Pick<Rows["trips"], "start_date" | "end_date">,
  todayIso: string,
): TripStatus {
  if (todayIso < trip.start_date) return "upcoming";
  if (todayIso > trip.end_date) return "past";
  return "current";
}

export function tripDayLabel(
  trip: Pick<Rows["trips"], "start_date" | "end_date">,
  todayIso: string,
): string {
  const total = dayCount(trip.start_date, trip.end_date);
  const status = tripStatus(trip, todayIso);
  if (status === "current") {
    const current = dayCount(trip.start_date, todayIso);
    return `Day ${current} of ${total}`;
  }
  if (status === "upcoming") {
    const daysUntil = dayCount(todayIso, trip.start_date) - 1;
    const prefix = daysUntil === 1 ? "Tomorrow" : `In ${daysUntil} days`;
    return `${prefix} · ${total} ${total === 1 ? "day" : "days"}`;
  }
  return `${total} ${total === 1 ? "day" : "days"}`;
}

export function sortTrips(
  trips: Rows["trips"][],
  todayIso: string,
): {
  current: Rows["trips"][];
  upcoming: Rows["trips"][];
  past: Rows["trips"][];
} {
  const current: Rows["trips"][] = [];
  const upcoming: Rows["trips"][] = [];
  const past: Rows["trips"][] = [];

  for (const trip of trips) {
    const status = tripStatus(trip, todayIso);
    if (status === "current") current.push(trip);
    else if (status === "upcoming") upcoming.push(trip);
    else past.push(trip);
  }

  current.sort(
    (a, b) =>
      a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name),
  );
  upcoming.sort(
    (a, b) =>
      a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name),
  );
  past.sort(
    (a, b) =>
      b.end_date.localeCompare(a.end_date) || a.name.localeCompare(b.name),
  );

  return { current, upcoming, past };
}

export function formatShortDate(isoDate: string): string {
  const p = parseUtcParts(isoDate);
  if (!p) return isoDate;
  return `${p.day} ${MONTHS[p.month - 1]}`;
}

export function formatDayChipDate(isoDate: string): string {
  const p = parseUtcParts(isoDate);
  if (!p) return isoDate;
  return `${DAYS[p.weekday]} ${p.day}`;
}

export function formatFullDate(isoDate: string): string {
  const p = parseUtcParts(isoDate);
  if (!p) return isoDate;
  return `${DAYS[p.weekday]}, ${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

export function formatDateRange(start: string, end: string): string {
  const s = parseUtcParts(start);
  const e = parseUtcParts(end);
  if (!s || !e) return `${start} – ${end}`;
  if (start === end) {
    return `${s.day} ${MONTHS[s.month - 1]} ${s.year}`;
  }
  if (s.year === e.year && s.month === e.month) {
    return `${s.day}–${e.day} ${MONTHS[s.month - 1]} ${s.year}`;
  }
  if (s.year === e.year) {
    return `${s.day} ${MONTHS[s.month - 1]} – ${e.day} ${MONTHS[e.month - 1]} ${s.year}`;
  }
  return `${s.day} ${MONTHS[s.month - 1]} ${s.year} – ${e.day} ${MONTHS[e.month - 1]} ${e.year}`;
}

export function stopsMovedToIdeasOnShorten(
  stops: Rows["stops"][],
  newDayCount: number,
): Rows["stops"][] {
  return stops.filter(
    (stop) => !stop.deleted_at && stop.day !== null && stop.day > newDayCount,
  );
}

export function validateTripForm(
  input: TripFormInput,
  options: {
    requireMeName: boolean;
    hasExpenses: boolean;
    originalCurrency?: string;
  },
): { ok: boolean; errors: TripFormErrors } {
  const errors: TripFormErrors = {};
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    errors.name = "Enter a trip name.";
  } else if (trimmedName.length > 80) {
    errors.name = "Trip name must be 80 characters or fewer.";
  }

  if (input.destination.length > 120) {
    errors.destination = "Destination must be 120 characters or fewer.";
  }

  const startOk = isIsoDate(input.start_date);
  const endOk = isIsoDate(input.end_date);
  if (!startOk) errors.start_date = "Choose a valid start date.";
  if (!endOk) errors.end_date = "Choose a valid end date.";
  if (startOk && endOk) {
    if (input.end_date < input.start_date) {
      errors.end_date = "End date must be on or after the start date.";
    } else if (dayCount(input.start_date, input.end_date) > 61) {
      errors.end_date = "A trip can have at most 61 days.";
    }
  }

  if (!/^[A-Z]{3}$/.test(input.currency)) {
    errors.currency = "Choose a 3-letter currency code.";
  } else if (
    options.hasExpenses &&
    options.originalCurrency &&
    input.currency !== options.originalCurrency
  ) {
    errors.currency =
      "Currency cannot be changed once the trip has an expense.";
  }

  if (options.requireMeName) {
    const trimmedMe = (input.meName ?? "").trim();
    if (!trimmedMe) {
      errors.meName = "Enter your name for this trip.";
    } else if (trimmedMe.length > 40) {
      errors.meName = "Name must be 40 characters or fewer.";
    }
  }

  return { ok: Object.keys(errors).length === 0, errors };
}

export const COMMON_CURRENCIES = [
  { code: "INR", label: "Indian Rupee (INR)" },
  { code: "USD", label: "US Dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British Pound (GBP)" },
  { code: "JPY", label: "Japanese Yen (JPY)" },
  { code: "KWD", label: "Kuwaiti Dinar (KWD)" },
  { code: "AED", label: "UAE Dirham (AED)" },
  { code: "SGD", label: "Singapore Dollar (SGD)" },
  { code: "THB", label: "Thai Baht (THB)" },
  { code: "AUD", label: "Australian Dollar (AUD)" },
] as const;
