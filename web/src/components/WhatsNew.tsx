import { useEffect, useRef, useState } from "react";
import { Key, useI18n } from "../i18n";
import Icon from "./Icon";

/** What's new for staff (owner, 2026-11-20): shown once per release on this device, the first time staff open the site.
 *  Bump RELEASE and the list when the next set of staff features ships. */
const RELEASE = "2026-11-20";
const STORE = "whatsNewSeen";
const ITEMS: { icon: Parameters<typeof Icon>[0]["name"]; title: Key; body: Key }[] = [
  { icon: "forward", title: "newsForwardTitle", body: "newsForwardBody" },
  { icon: "check", title: "newsDoneTitle", body: "newsDoneBody" },
  { icon: "heart", title: "newsSolvedTitle", body: "newsSolvedBody" },
  { icon: "alert", title: "newsConfirmTitle", body: "newsConfirmBody" },
];

function seen() { try { return localStorage.getItem(STORE) === RELEASE; } catch { return false; } }
function markSeen() { try { localStorage.setItem(STORE, RELEASE); } catch { /* private mode: shows again next time */ } }

export default function WhatsNew() {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => !seen());
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => { markSeen(); setOpen(false); };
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
          {ITEMS.map((x) => (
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
