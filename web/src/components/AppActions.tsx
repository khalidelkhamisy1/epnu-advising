import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { enablePush, isIOS, isStandalone, pushSupported, saveSubscription } from "../push";
import Icon from "./Icon";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;          // Chrome/Edge/Android fire this once, early
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((f) => f()); });
}

/** "More" page rows: install the app, turn on notifications (step 11). Hidden once done. */
export default function AppActions() {
  const { t } = useI18n();
  const { session } = useAuth();
  const [, tick] = useState(0);
  const [perm, setPerm] = useState(pushSupported() ? Notification.permission : "unsupported");
  const [hint, setHint] = useState("");

  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  // a device that already allowed notifications is re-linked to whoever signs in on it
  useEffect(() => { if (session && perm === "granted") saveSubscription(); }, [session?.user.id, perm]);
  useEffect(() => { if (hint) { const h = setTimeout(() => setHint(""), 6000); return () => clearTimeout(h); } }, [hint]);

  async function install() {
    if (deferred) {
      await deferred.prompt();
      deferred = null;
      tick((n) => n + 1);
    } else setHint(t(isIOS() ? "installIOS" : "installMenu"));
  }

  async function notify() {
    if (!pushSupported()) return setHint(t(isIOS() && !isStandalone() ? "notifyIOS" : "notifyUnsupported"));
    const r = await enablePush();
    setPerm(Notification.permission);
    setHint(r === "ok" ? t("notifyOn") : r === "denied" ? t("notifyDenied") : t("error"));
  }

  const showInstall = !isStandalone();
  return (
    <>
      {showInstall && <li><button onClick={install}><Icon name="install" className="ico" />{t("installApp")}</button></li>}
      <li>
        <button onClick={notify} disabled={perm === "granted"}>
          <Icon name="bell" className="ico" />{t("enableNotify")}
          {perm === "granted" && <span className="val"><Icon name="check" size={18} /></span>}
        </button>
      </li>
      {hint && <div className="toast" role="status" onClick={() => setHint("")}>{hint}</div>}
    </>
  );
}

const DISMISS_KEY = "installPromptDismissed";
const DISMISS_DAYS = 3;

/** Popup on opening the site in a browser (not the installed app): install it (owner, 2026-11-13).
 *  Android/Chrome: one tap opens the browser's install dialog. iPhone: the Share → Add to Home Screen steps.
 *  "Not now" hides it for 3 days on this device. */
export function InstallPrompt() {
  const { t } = useI18n();
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    let dismissed = 0;
    try { dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0); } catch { /* private mode */ }
    if (Date.now() - dismissed < DISMISS_DAYS * 864e5) return;
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    const h = setTimeout(() => setOpen(true), 1200);     // give the browser a moment to offer the install event
    return () => { listeners.delete(f); clearTimeout(h); };
  }, []);

  function later() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setOpen(false);
  }
  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const r = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
    deferred = null;
    if (r.outcome === "accepted") setOpen(false); else later();
  }

  if (!open || isStandalone()) return null;
  return (
    <div className="sheet-backdrop" onClick={later}>
      <div className="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.stopPropagation()}>
        <img src="/icon-192.png" alt="" width={64} height={64} />
        <h2 id="install-title">{t("installTitle")}</h2>
        <p className="muted">{t("installBody")}</p>
        {deferred ? null : <p className="notice">{t(isIOS() ? "installIOS" : "installMenu")}</p>}
        <div className="install-actions">
          {deferred && <button className="btn primary lg block" onClick={install}><Icon name="install" />{t("installNow")}</button>}
          <button className="btn ghost block" onClick={later}>{t("notNow")}</button>
        </div>
      </div>
    </div>
  );
}
