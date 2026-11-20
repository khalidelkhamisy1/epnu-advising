import type { ExamType } from "./components/ExamExcuseForm";

/** 0049: "Edit" on a request opens the same form filled with what the student sent. After the new request is sent,
 *  the old one (`replaces`) is deleted. Only until a staff member replies. */
export interface Draft {
  replaces: number;
  body: string;
  subject?: string;
  absence?: { course: string; type: "lecture" | "section" | "lab"; weeks: number[] }[];
  courses?: string[];
  excuse?: { course: string; type: ExamType; date: string }[];
  reason?: "medical" | "other";
  clash?: { a: string; b: string; type: ExamType; date: string }[];
  issue?: { course: string; issue: string; session?: "lecture" | "section"; nos?: number[]; exam?: ExamType };
}
