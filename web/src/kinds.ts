import type { IconName } from "./components/Icon";
import type { Key } from "./i18n";

// Every request type in one place (0012, 0013, 0019). Course kinds keep their course rows in regrade_items.
export type Kind = "question" | "absence" | "regrade" | "exam_excuse" | "exam_clash" | "withdraw" | "support" | "course_issue";
export type CourseKind = "regrade" | "exam_excuse" | "exam_clash" | "withdraw" | "course_issue";

export const KINDS: { k: Kind; icon: IconName; label: Key; desc: Key }[] = [
  { k: "absence", icon: "absence", label: "kindAbsence", desc: "typeAbsenceDesc" },
  { k: "exam_excuse", icon: "examExcuse", label: "kindExamExcuse", desc: "typeExamExcuseDesc" },
  { k: "exam_clash", icon: "clash", label: "kindExamClash", desc: "typeExamClashDesc" },
  { k: "course_issue", icon: "book", label: "kindCourseIssue", desc: "typeCourseIssueDesc" },   // 0028
  { k: "regrade", icon: "regrade", label: "kindRegrade", desc: "typeRegradeDesc" },
  { k: "withdraw", icon: "withdraw", label: "kindWithdraw", desc: "typeWithdrawDesc" },
  { k: "support", icon: "heart", label: "kindSupport", desc: "typeSupportDesc" },   // 0025
  { k: "question", icon: "question", label: "kindQuestion", desc: "typeQuestionDesc" },
];

/** What a student can send now. Midterm regrade was removed (owner, 2026-11-13); old regrade requests still show by KINDS. */
export const NEW_KINDS = KINDS.filter((x) => x.k !== "regrade");

export const COMMENT_LABEL: Record<CourseKind, Key> = {
  regrade: "regradeComment", exam_excuse: "examExcuseComment", exam_clash: "examClashComment", withdraw: "withdrawComment",
  course_issue: "issueDetails",
};

export const isCourseKind = (k?: string | null): k is CourseKind =>
  k === "regrade" || k === "exam_excuse" || k === "exam_clash" || k === "withdraw" || k === "course_issue";

export const kindOf = (k?: string | null) => KINDS.find((x) => x.k === k) ?? KINDS[KINDS.length - 1];

/** A request still waiting for a staff reply after this long is overdue (owner, 2026-11-13). The clock is
 *  threads.waiting_since (0035): a student follow-up does not restart it. */
export const OVERDUE_HOURS = 48;
export const ESCALATE_HOURS = 72;
export const isOverdue = (th: { status: string; waiting_since?: string | null; updated_at: string }, hours = OVERDUE_HOURS) =>
  th.status === "open" && Date.now() - new Date(th.waiting_since ?? th.updated_at).getTime() > hours * 3600e3;
