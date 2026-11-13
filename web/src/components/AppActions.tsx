import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { enablePush, isIOS, isStandalone, pushSupported, saveSubscription } from "../push";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;          // Chrome/Edge/Android fire this once, early
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((f) => f()); });
}

/** Top-bar buttons: install the app, turn on notifications (step 11). */
export default function AppActions() {
  const { t } = useI18n();
  const { session } = useAuth();
  const [, tick] = useState(0);
  const [perm, setPerm] = useState(pushSupported() ? Notification.permission : "unsupported");
  const [hint, setHint] = useState("");

  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  // a device that already allowed notifications is re-linked to whoever signs in on it
  useEffect(() => { if (session && perm === "granted") saveSubscription(); }, [session?.user.id, perm]);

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

  const showInstall = !isStandalone() && (!!deferred || isIOS());
  const showNotify = !!session && perm !== "granted";
  return (
    <>
      {showInstall && <button className="btn ghost small" onClick={install}>{t("installApp")}</button>}
      {showNotify && <button className="btn ghost small" onClick={notify}>🔔 {t("enableNotify")}</button>}
      {hint && <div className="toast" role="status" onClick={() => setHint("")}>{hint}</div>}
    </>
  );
}
