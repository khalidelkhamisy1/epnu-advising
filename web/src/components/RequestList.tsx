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

/** One list row per request. Line 1: who / what + status. Line 2: type, ID / subject + time. Unread dot at the start.
 *  The admin gets a delete button on each row (onDelete; the server allows only the admin, 0017). */
export default function RequestList({ threads, compact = false, empty, onDelete }:
  { threads: Thread[] | null; compact?: boolean; empty: ReactNode; onDelete?: (th: Thread) => void }) {
  const { lang, t } = useI18n();
  const { profile } = useAuth();
  const staff = profile?.role !== "student";
  if (threads === null)
    return <div className="stack" aria-busy="true">{[0, 1, 2].slice(0, compact ? 2 : 3).map((i) => <div key={i} className="skeleton" style={{ height: 72 }} />)}</div>;
  if (!threads.length) return <>{empty}</>;
  return (
    <ul className="list req-list">
      {threads.map((th) => {
        const plain = th.kind === "question" || !th.kind;
        const title = staff ? (th.students?.name ?? th.student_id) : subjectText(th, lang);
        return (
          <li key={th.id} className="rq-row">
            <Link to={`/thread/${th.id}`} className={`req-link${th.unread ? " unread" : ""}`}>
              <span className="req-dot">{th.unread ? <span className="dot" aria-label={t("unreadCount")} /> : null}</span>
              <div className="req-body">
                <div className="req-line">
                  <span className={`req-title${!staff && !plain ? ` type-tag ${th.kind}` : ""}`}><bdi>{title}</bdi></span>
                  {staff && isOverdue(th.status, th.updated_at) ? <span className="badge late">{t("overdue")}</span> : <StatusBadge status={th.status} />}
                </div>
                <div className="req-line">
                  <span className="req-sub">
                    {(staff || plain) && <TypeTag kind={th.kind} />}
                    {staff && <span className="req-id">{plain && <><bdi>{th.subject}</bdi> · </>}<bdi className="num">{th.student_id}</bdi></span>}
                  </span>
                  <time className="req-time">{short(th.updated_at, lang)}</time>
                </div>
              </div>
            </Link>
            {onDelete && (
              <button type="button" className="icon-btn req-del" aria-label={`${t("deleteThread")}: ${title}`} onClick={() => onDelete(th)}>
                <Icon name="trash" size={18} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
