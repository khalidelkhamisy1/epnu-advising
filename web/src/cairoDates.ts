// Cairo-day helpers shared by the admin statistics and the dean dashboard (verifier S2, step 17).
/** Start of the current semester: September (fall) or February (spring). */
export function semesterStart(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  if (m >= 9) return `${y}-09-01`;
  if (m === 1) return `${y - 1}-09-01`;
  return `${y}-02-01`;
}
// Days are Cairo days (verifier S2): the range starts and ends at Cairo midnight, not UTC midnight, and the report
// shows Cairo dates, so a request sent at 1 a.m. Cairo time counts on its own day. Summer time follows Intl.
const cairoDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });
const cairoHourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" });
export const cairoDay = (d: Date | string) => cairoDateFormat.format(new Date(d));
export const today = () => cairoDay(new Date());
export const nextDay = (d: string) => new Date(new Date(d + "T00:00:00Z").getTime() + 864e5).toISOString().slice(0, 10);
const cairoOffset = (at: Date) =>      // hours ahead of UTC in Cairo at that instant (2 or 3)
  (Number(cairoHourFormat.format(at)) - at.getUTCHours() + 24) % 24;
/** First instant of Cairo day d (YYYY-MM-DD), as UTC ISO. On a summer-time change day the day does not start at a
 *  plain 00:00 (spring: 00:00 is skipped; autumn: 23:00-24:00 of the day before repeats), so try the offsets of the
 *  day before and of the day itself and keep the earliest instant that already falls on day d in Cairo. */
export function cairoStart(d: string) {
  const noon = Date.parse(d + "T12:00:00Z");
  const offs = new Set([cairoOffset(new Date(noon - 864e5)), cairoOffset(new Date(noon))]);
  const starts = [...offs].map((o) => Date.parse(d + "T00:00:00Z") - o * 3600e3).filter((x) => cairoDay(new Date(x)) === d);
  return new Date(Math.min(...starts)).toISOString();
}
