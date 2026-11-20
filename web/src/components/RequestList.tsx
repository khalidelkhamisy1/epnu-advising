import { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { fmtTime, Lang, TZ, useI18n } from "../i18n";
import { Thread } from "../supabase";
import { isOverdue, kindOf } from "../kinds";
import { subjectText } from "../threads";
import Icon from "./Icon";
import { AbsenceDecisionBadge, StatusBadge } from "./Layout";

/** Today: the time; earlier: day and month (WhatsApp-style list dates). */
function short(iso: string, lang: Lang) {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
  if (day(new Date(iso)) === day(new Date())) return fmtTime(iso, lang);
  return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", timeZone: TZ });
}

/** One list row per request (redesign, owner 2026-11-13): a type tile (icon + colour, unread dot), then
 *  line 1: who / what + time, line 2: type, subject / ID + status. The admin gets a delete button (onDelete, 0017). */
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
        const k = kindOf(th.kind);
        const plain = k.k === "question";
        const kindLabel = t(k.label);
        const title = staff ? (th.students?.name ?? th.student_id) : subjectText(th, lang);
        const showKind = staff || title !== kindLabel;
        return (
          <li key={th.id} className="rq-row">
            <Link to={`/thread/${th.id}`} className={`req-link${th.unread ? " unread" : ""}`}>
              <span className="req-tile" style={{ "--k": `var(--t-${k.k})` } as CSSProperties}>
                <Icon name={k.icon} size={20} />
                {th.unread && <span className="req-unread" aria-label={t("unreadCount")} />}
              </span>
              <div className="req-body">
                <div className="req-line">
                  <span className="req-title"><bdi>{title}</bdi></span>
                  <time className="req-time">{short(th.updated_at, lang)}</time>
                </div>
                <div className="req-line">
                  <span className="req-sub">
                    {showKind && <span className="req-kind">{kindLabel}</span>}
                    {staff && plain && th.subject && <bdi className="req-subject">{th.subject}</bdi>}
                    {staff && !plain && th.subject.includes(": ") && <bdi className="req-subject" dir="ltr">{th.subject.split(" / ")[1]?.split(": ")[1]}</bdi>}
                    {staff && <bdi className="num req-sid">{th.student_id}</bdi>}
                  </span>
                  {!staff && th.absence_decision ? <AbsenceDecisionBadge decision={th.absence_decision} />
                    : staff && isOverdue(th) ? <span className="badge late">{t("overdue")}</span> : <StatusBadge status={th.status} />}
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
