import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { fmtTime, Lang, TZ, useI18n } from "../i18n";
import { Thread } from "../supabase";
import { isOverdue } from "../kinds";
import { subjectText } from "../threads";
import Icon from "./Icon";
import { StatusBadge, TypeTag } from "./Layout";

/** Today: the time; earlier: day and month (WhatsApp-style list dates). */
function short(iso: string, lang: Lang) {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
  if (day(new Date(iso)) === day(new Date())) return fmtTime(iso, lang);
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", timeZone: TZ });
}

/** One list row per request: type, subject (and student for staff), time, status, unread dot. */
export default function RequestList({ threads, compact = false, empty }: { threads: Thread[] | null; compact?: boolean; empty: ReactNode }) {
  const { lang, t } = useI18n();
  const { profile } = useAuth();
  const staff = profile?.role !== "student";
  if (threads === null)
    return <div className="stack" aria-busy="true">{[0, 1, 2].slice(0, compact ? 2 : 3).map((i) => <div key={i} className="skeleton" style={{ height: 56 }} />)}</div>;
  if (!threads.length) return <>{empty}</>;
  return (
    <ul className="list">
      {threads.map((th) => (
        <li key={th.id}>
          <Link to={`/thread/${th.id}`} className={`list-link${th.unread ? " unread" : ""}`}>
            {th.unread ? <span className="dot" aria-label={t("unreadCount")} /> : null}
            <div className="list-main">
              {staff || th.kind === "question" || !th.kind ? (
                <>
                  <TypeTag kind={th.kind} />
                  <span className="list-title" dir="auto">{staff ? (th.students?.name ?? th.student_id) : subjectText(th, lang)}</span>
                </>
              ) : <span className={`list-title type-tag ${th.kind}`}>{subjectText(th, lang)}</span>}
              {staff && <span className="list-sub" dir="auto">{th.kind === "question" || !th.kind ? `${th.subject} · ` : ""}{th.student_id}</span>}
            </div>
            <div className="list-meta">
              {staff && isOverdue(th.status, th.updated_at) ? <span className="badge late">{t("overdue")}</span> : <StatusBadge status={th.status} />}
              <time>{short(th.updated_at, lang)}</time>
            </div>
            <Icon name="chevron" size={18} className="chev" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
