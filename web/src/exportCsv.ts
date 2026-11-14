import type { CourseKind } from "./kinds";
import { supabase } from "./supabase";

// Advisor export (step 11, 0019): absence / course-request rows as CSV that Excel opens with Arabic intact (UTF-8 BOM).
// Reads through the caller's RLS only, so an advisor exports only threads they can already see.
type Kind = "absence" | CourseKind;

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;          // no formula injection when opened in Excel
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const EXPORT_LIMIT = 5000;

export async function exportRequests(kind: Kind, groups: string[] | null): Promise<number> {
  const table = kind === "absence" ? "absence_items" : "regrade_items";
  const cols = kind === "absence" ? "course, session_type, week" : kind === "exam_excuse" ? "course, exam_type, exam_date"
    : kind === "exam_clash" ? "course, clash_group, exam_type, exam_date"
    : kind === "course_issue" ? "course, issue, session_type, session_nos, exam_type" : "course";
  let q = supabase.from(table)
    .select(`${cols}, threads!inner(id, created_at, status, student_id, excuse_reason, students!inner(name, group_code))`)
    .order("thread_id", { ascending: false }).limit(EXPORT_LIMIT);
  if (kind !== "absence") q = q.eq("threads.kind", kind);          // course kinds share regrade_items
  if (groups) q = q.in("threads.students.group_code", groups);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as any[];
  if (!rows.length) return 0;

  // the student's comment = first message of each thread
  const ids = [...new Set(rows.map((r) => r.threads.id as number))];
  const first = new Map<number, string>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data: m } = await supabase.from("messages").select("thread_id, body, created_at")
      .in("thread_id", ids.slice(i, i + 150)).order("created_at");
    for (const x of (m ?? []) as { thread_id: number; body: string }[]) if (!first.has(x.thread_id)) first.set(x.thread_id, x.body);
  }

  const head = kind === "absence"
    ? ["Student ID", "Name", "Group", "Course", "Type", "Week", "Date", "Status", "Comment"]
    : kind === "exam_excuse"
      ? ["Student ID", "Name", "Group", "Course", "Exam type", "Exam date", "Reason", "Date", "Status", "Comment"]
      : kind === "exam_clash"
        ? ["Student ID", "Name", "Group", "Course", "Clash #", "Exam type", "Exam date", "Date", "Status", "Comment"]
        : kind === "course_issue"
          ? ["Student ID", "Name", "Group", "Course", "Problem", "Lecture / section", "Numbers", "Exam type", "Date", "Status", "Comment"]
          : ["Student ID", "Name", "Group", "Course", "Date", "Status", "Comment"];
  const lines = rows.map((r) => {
    const th = r.threads;
    const base = [th.student_id, th.students?.name, th.students?.group_code, r.course];
    const tail = [th.created_at.slice(0, 10), th.status, first.get(th.id) ?? ""];
    const mid = kind === "absence" ? [r.session_type, r.week] : kind === "exam_excuse" ? [r.exam_type, r.exam_date, th.excuse_reason]
      : kind === "exam_clash" ? [r.clash_group, r.exam_type, r.exam_date]
      : kind === "course_issue" ? [r.issue, r.session_type, (r.session_nos ?? []).join(" "), r.exam_type] : [];
    return [...base, ...mid, ...tail].map(cell).join(",");
  });
  const blob = new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return rows.length;
}
