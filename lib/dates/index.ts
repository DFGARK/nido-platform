export const BUSINESS_TZ = "America/Guatemala";

type Loc = "es" | "en" | string;
const tag = (l: Loc) => (l === "en" ? "en-US" : "es-GT");

export function fmtDate(d: string | Date, locale: Loc, opts: Intl.DateTimeFormatOptions = { dateStyle: "long" }) {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: BUSINESS_TZ, ...opts }).format(new Date(d));
}
export function fmtTime(d: string | Date, locale: Loc) {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: BUSINESS_TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));
}
export function fmtDateTime(d: string | Date, locale: Loc) {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: BUSINESS_TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(d));
}
/** Local calendar date (YYYY-MM-DD) in the business time zone. */
export function localDay(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function addDays(day: string, n: number): string {
  const [y, m, dd] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, dd + n));
  return dt.toISOString().slice(0, 10);
}
/** "HH:MM" business-local time to a UTC ISO string on a local date (Guatemala is UTC-6, no DST). */
export function localToIso(day: string, hhmm: string): string {
  return new Date(`${day}T${hhmm}:00-06:00`).toISOString();
}
export function minutesSince(d: string | Date, now = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(d).getTime()) / 60000));
}
export const WEEKDAYS: Record<"es" | "en", string[]> = {
  es: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
/** "HH:MM" (24h) of an instant in the business time zone. */
export function localHHMM(d: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d));
}
