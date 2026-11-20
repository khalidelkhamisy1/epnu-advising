import { useEffect, useRef, useState } from "react";
import { Key, useI18n } from "../i18n";
import Icon from "./Icon";

/** What's new (owner, 2026-11-20): shown once per release on this device, the first time someone opens the site.
 *  Staff and students get their own list and their own "seen" mark. Bump RELEASE and the lists for the next set. */
const RELEASE = "2026-11-20";
type Item = { icon: Parameters<typeof Icon>[0]["name"]; title: Key; body: Key };
const STAFF: Item[] = [
  { icon: "forward", title: "newsForwardTitle", body: "newsForwardBody" },
  { icon: "check", title: "newsDoneTitle", body: "newsDoneBody" },
  { icon: "heart", title: "newsSolvedTitle", body: "newsSolvedBody" },
  { icon: "alert", title: "newsConfirmTitle", body: "newsConfirmBody" },
];
const STUDENT: Item[] = [
  { icon: "alert", title: "newsStConfirmTitle", body: "newsStConfirmBody" },
  { icon: "regrade", title: "newsStEditTitle", body: "newsStEditBody" },
  { icon: "check", title: "newsStSolvedTitle", body: "newsStSolvedBody" },
  { icon: "forward", title: "newsStForwardTitle", body: "newsStForwardBody" },
];

export default function WhatsNew({ student = false }: { student?: boolean }) {
  const { t } = useI18n();
  const store = student ? "whatsNewSeenStudent" : "whatsNewSeen";
  const items = student ? STUDENT : STAFF;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(store) !== RELEASE; } catch { return true; } });
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    try { localStorage.setItem(store, RELEASE); } catch { /* private mode: shows again next time */ }
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    ok.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="install-sheet confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="news-title" onClick={(e) => e.stopPropagation()}>
        <span className="gate-hero"><Icon name="megaphone" size={28} /></span>
        <h2 id="news-title">{t("newsTitle")}</h2>
        <ul className="news-list">
          {items.map((x) => (
            <li key={x.title}>
              <span className="news-ico"><Icon name={x.icon} size={20} /></span>
              <div><b>{t(x.title)}</b><p className="muted">{t(x.body)}</p></div>
            </li>
          ))}
        </ul>
        <div className="install-actions">
          <button ref={ok} className="btn primary lg block" onClick={close}>{t("newsOk")}</button>
        </div>
      </div>
    </div>
  );
}
