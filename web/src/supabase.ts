import { createClient } from "@supabase/supabase-js";

// Browser uses the publishable key only; every row is protected by RLS (supabase/migrations).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
);

// Sign-in e-mail is internal (never mailed): <login>@advising.epnu.local
export const LOGIN_DOMAIN = "advising.epnu.local";
export const loginEmail = (login: string) => `${login.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

export type Role = "student" | "advisor" | "admin";
export interface Profile {
  user_id: string;
  role: Role;
  student_id: string | null;
  staff_name: string | null;
  must_choose_password: boolean;
  lang: "ar" | "en";
}
export interface Thread {
  id: number;
  student_id: string;
  subject: string;
  status: "open" | "answered" | "closed";
  kind?: import("./kinds").Kind;
  excuse_reason?: "medical" | "other" | null;   // exam excuse only (0023)
  created_at: string;
  updated_at: string;
  last_sender?: string | null;
  students?: { name: string | null; group_code?: string } | null;
  unread?: boolean;
}
export interface Message {
  id: number;
  thread_id: number;
  sender: string;
  body: string;
  created_at: string;
}

/** Groups this staff member advises. The admin can read every row, so advisor pages must scope by this,
 *  never by "whatever RLS returns" (step-7 verifier). */
export async function myGroupCodes(staffName: string | null | undefined): Promise<string[]> {
  if (!staffName) return [];
  const { data } = await supabase.from("group_advisors").select("group_code").eq("staff_name", staffName);
  return ((data as { group_code: string }[]) ?? []).map((g) => g.group_code).sort();
}
