// Step 18 (0041): data for the dean dashboard. Every number comes from a SECURITY DEFINER function that refuses
// anyone who is not dean or admin; the browser never reads threads or messages of other people directly.
import { useEffect, useState } from "react";
import { cairoStart, nextDay } from "../cairoDates";
import type { Key } from "../i18n";
import { supabase } from "../supabase";

export interface Overview {
  students_active: number; students_inactive: number; accounts: number; signed_in: number; active_7d: number; with_courses: number;
  by_cohort: { cohort: string; n: number; signed_in: number }[];
  by_group: { group: string; cohort: string; n: number; signed_in: number; advisors: string[] }[];
  staff_total: number; advisors: number; staff_logins: number; staff_signed_in: number; groups: number;
  open_now: number; overdue_48h: number;
}
export interface StaffRow {
  staff: string; is_advisor: boolean; groups: string[]; students: number; received: number; answered_48h: number;
  first_replies: number; avg_first_reply_hours: number | null; replied_in: number; open_now: number; overdue_now: number;
  office_slots: number; office_booked: number; last_reply_at: string | null; has_login: boolean; last_sign_in_at: string | null;
}
export interface StaffThread {
  id: number; subject: string; kind: string; status: "open" | "answered" | "closed"; student_id: string; student_name: string | null;
  group: string | null; created_at: string; updated_at: string; staff_msgs: number; first_staff_reply_at: string | null;
}
export interface DeanThread {
  id: number; subject: string; kind: string; status: "open" | "answered" | "closed"; student_id: string; student_name: string | null;
  group: string | null; created_at: string; closed_at: string | null; closed_by: string | null;
  messages: { id: number; at: string; body: string; from_student: boolean; who: string | null; role: string | null }[];
}
export interface CourseCount { course: string; kind: string; n: number }
export interface Stats {
  total: number; replied: number; avg_reply_hours: number | null; open_now: number; overdue_48h: number; overdue_72h: number;
  by_kind: Record<string, number>; by_course: CourseCount[];
}

export const getStaff = (from: string, to: string) => supabase.rpc("dean_staff", { p_from: from, p_to: to });
export const getStaffThreads = (name: string) => supabase.rpc("dean_staff_threads", { p_staff: name });
export const getThread = (id: number) => supabase.rpc("dean_thread", { p_id: id });

type Summary = { ov: Overview; staff: StaffRow[]; st: Stats };

export function useDeanSummary(from: string, to: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Summary | null } | null>(null);
  const key = `${from}/${to}/${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const a = cairoStart(from), b = cairoStart(nextDay(to));
    setResult(null);
    void Promise.all([
      supabase.rpc("dean_overview").abortSignal(signal),
      getStaff(a, b).abortSignal(signal),
      supabase.rpc("admin_stats", { p_from: a, p_to: b }).abortSignal(signal),
    ]).then(([o, s, x]) => {
      if (signal.aborted) return;
      const data = o.error || s.error || x.error || !o.data || !x.data
        ? null
        : { ov: o.data as Overview, staff: (s.data as StaffRow[]) ?? [], st: x.data as Stats };
      setResult({ key, data });
    });
    return () => controller.abort();
  }, [from, to, key]);

  const current = result?.key === key ? result : null;
  return { data: current?.data, loading: !current, error: current?.data === null, retry: () => setAttempt((n) => n + 1) };
}

export const hoursLabel = (h: number | null, t: (k: Key) => string) => (h === null ? "—" : `${h} ${t("hoursShort")}`);

/** Reply speed band: fast = first reply within a day on average and nothing overdue; ok = within 48 h; slow = later or overdue. */
export function speed(r: StaffRow): "fast" | "ok" | "slow" | "none" {
  if (r.avg_first_reply_hours === null && r.overdue_now === 0) return "none";
  if (r.overdue_now > 0 || (r.avg_first_reply_hours ?? 0) > 48) return "slow";
  return (r.avg_first_reply_hours ?? 0) <= 24 ? "fast" : "ok";
}

/** Staff ranked by reply speed: who replied first, fastest on top; staff with no requests at the end. */
export function ranked(rows: StaffRow[]): StaffRow[] {
  const relevant = rows.filter((r) => r.is_advisor || r.received > 0 || r.first_replies > 0 || r.open_now > 0);
  // nothing overdue first, then the fastest average first reply; no replies yet at the end
  return relevant.sort((a, b) => {
    const late = Number(a.overdue_now > 0) - Number(b.overdue_now > 0);
    if (late) return late;
    const ha = a.avg_first_reply_hours ?? Infinity, hb = b.avg_first_reply_hours ?? Infinity;
    return ha === hb ? a.staff.localeCompare(b.staff) : ha < hb ? -1 : 1;
  });
}

/** Courses with the most requests: one row per course, all request types added up, the split kept as text. */
export function topCourses(byCourse: CourseCount[], label: (kind: string) => string, n = 10) {
  const m = new Map<string, { n: number; parts: string[] }>();
  for (const c of byCourse) {
    const x = m.get(c.course) ?? { n: 0, parts: [] };
    x.n += c.n;
    x.parts.push(`${label(c.kind)} ${c.n}`);
    m.set(c.course, x);
  }
  return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([course, x]) => ({ label: course, n: x.n, extra: x.parts.join("، ") }));
}

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
