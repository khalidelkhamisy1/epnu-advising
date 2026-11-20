import { createClient } from "@supabase/supabase-js";

// Browser uses the publishable key only; every row is protected by RLS (supabase/migrations).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
);

// Sign-in e-mail is internal (never mailed): <login>@advising.epnu.local
export const LOGIN_DOMAIN = "advising.epnu.local";
export const loginEmail = (login: string) => `${login.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

export type Role = "student" | "advisor" | "admin" | "dean";   // dean: read-only dashboard (0041)
export interface Profile {
  user_id: string;
  role: Role;
  student_id: string | null;
  staff_name: string | null;
  must_choose_password: boolean;
  lang: "ar" | "en";
}
/** Column the overdue clock reads: threads.waiting_since (0035), or updated_at while the live database does not have
 *  it yet, so the site keeps working if it is deployed before the migration. A missing column is Postgres 42703. */
let waitCol: Promise<"waiting_since" | "updated_at"> | null = null;
export function overdueColumn() {
  waitCol ??= (async () => {
    const { error } = await supabase.from("threads").select("waiting_since").limit(1);
    if (error && error.code !== "42703") waitCol = null;          // network hiccup: ask again next time
    return error?.code === "42703" ? "updated_at" : "waiting_since";
  })();
  return waitCol;
}

export interface Thread {
  id: number;
  student_id: string;
  subject: string;
  status: "open" | "answered" | "closed";
  kind?: import("./kinds").Kind;
  excuse_reason?: "medical" | "other" | null;   // exam excuse only (0023)
  absence_decision?: "accepted" | "rejected" | null;
  absence_decision_reason?: string | null;
  created_at: string;
  updated_at: string;
  waiting_since?: string | null;   // open since the student started waiting for a staff reply (0035)
  last_sender?: string | null;
  routed?: boolean;                 // also reached course / attendance coordinators (0030)
  closed_at?: string | null;
  closed_by?: string | null;        // 'Student' when the student closed it (0047)
  done_at?: string | null;
  forwarded_to?: string | null;     // 0048: forwarded by the group advisor / admin to this person
  forwarded_via?: "coordinator" | "attendance" | "section" | null;
  forwarded_by?: string | null;
  forwarded_at?: string | null;          // staff marked it done: student messages no longer count as late (0047)
  students?: { name: string | null; group_code?: string } | null;
  unread?: boolean;
}
export interface Message {
  id: number;
  thread_id: number;
  sender: string;
  sender_name?: string | null;      // staff writer and role, set by the server (0030)
  sender_role?: "advisor" | "coordinator" | "attendance" | "section" | "admin" | null;
  body: string;
  created_at: string;
}

/** Groups this staff member advises. The admin can read every row, so advisor pages must scope by this,
 *  never by "whatever RLS returns" (step-7 verifier). */
// A staff member's groups change rarely (admin action), but the inbox and the tab bar ask every few seconds:
// keep the answer for 5 minutes (optimisation, 2026-11-14). A failed read is not cached.
const groupCache = new Map<string, { at: number; codes: string[] }>();
const GROUP_TTL = 5 * 60e3;
export async function myGroupCodes(staffName: string | null | undefined): Promise<string[]> {
  if (!staffName) return [];
  const hit = groupCache.get(staffName);
  if (hit && Date.now() - hit.at < GROUP_TTL) return hit.codes;
  const { data, error } = await supabase.from("group_advisors").select("group_code").eq("staff_name", staffName);
  const codes = ((data as { group_code: string }[]) ?? []).map((g) => g.group_code).sort();
  if (!error) groupCache.set(staffName, { at: Date.now(), codes });
  return codes;
}
/** After the admin changes group advisors, forget the cached lists. */
export const clearGroupCache = () => groupCache.clear();
