import { ReactNode, useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { enablePush, forgetDevice, isIOS, isStandalone, pushSupported, saveSubscription } from "../push";
import { supabase } from "../supabase";
import Icon from "./Icon";
import Layout from "./Layout";
import { NotifyTipSheet, platform, tipSeen } from "./NotifyTips";

// Notifications are required (owner, 2026-11-13): nobody uses the site until this device allows them.
// Browsers only ask after a tap, so this is a screen with one button, not a silent switch-on.
//  - iPhone outside the installed app: push does not exist there, so the screen shows how to add the app first.
//  - blocked in the browser: steps to allow it; the screen lets go by itself once it is allowed.
//  - a browser with no notifications at all (e.g. inside WhatsApp / Facebook): open in Chrome / Safari, with a
//    small "continue" so nobody is locked out on a device that cannot comply.
type State = "ok" | "ask" | "denied" | "ios" | "unsupported";
const SKIP_KEY = "notifyUnsupportedSkip";

function current(): State {
  if (!pushSupported()) {
    if (isIOS() && !isStandalone()) return "ios";
    try { if (sessionStorage.getItem(SKIP_KEY)) return "ok"; } catch { /* ignore */ }
    return "unsupported";
  }
  return Notification.permission === "granted" ? "ok" : Notification.permission === "denied" ? "denied" : "ask";
}

export default function RequireNotifications({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<State>(current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tip, setTip] = useState(false);       // pop-up steps, once, right after turning notifications on

  // link this device to whoever is signed in (also after a permission given in the browser settings)
  useEffect(() => { if (state === "ok" && pushSupported() && Notification.permission === "granted") saveSubscription(); }, [state]);

  // when the person allows notifications in the browser settings, let them in without a reload
  useEffect(() => {
    if (state === "ok") return;
    const recheck = () => setState(current());
    let status: PermissionStatus | null = null;
    navigator.permissions?.query({ name: "notifications" as PermissionName }).then((s) => { status = s; s.onchange = recheck; }).catch(() => {});
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      if (status) status.onchange = null;
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [state]);

  async function turnOn() {
    setBusy(true);
    setErr("");
    const r = await enablePush();
    setBusy(false);
    if (r === "error") setErr(t("error"));
    const next = current();
    if (next === "ok" && platform() && !tipSeen()) setTip(true);
    setState(next);
  }
  function skip() {
    try { sessionStorage.setItem(SKIP_KEY, "1"); } catch { /* ignore */ }
    setState("ok");
  }
  async function signOut() { await forgetDevice(); await supabase.auth.signOut(); }

  if (state === "ok") return <>{children}{tip && <NotifyTipSheet onClose={() => setTip(false)} />}</>;
  const steps = state === "denied" ? ["notifyStepLock", "notifyStepAllow", "notifyStepBack"] as const
    : state === "ios" ? ["iosStepSafari", "iosStepShare", "iosStepAdd", "iosStepOpen"] as const : null;
  return (
    <Layout>
      <div className="card narrow stack gate">
        <span className={`gate-hero${state === "denied" ? " bad" : ""}`}><Icon name="bell" size={30} /></span>
        <h1>{t(state === "ask" ? "notifyGateTitle" : state === "denied" ? "notifyBlockedTitle" : state === "ios" ? "notifyIOSTitle" : "notifyUnsupportedTitle")}</h1>
        <p className="muted">{t(state === "ask" ? "notifyGateWhy" : state === "denied" ? "notifyBlockedWhy" : state === "ios" ? "notifyIOSWhy" : "notifyUnsupportedWhy")}</p>
        {steps && <ol className="gate-steps">{steps.map((k) => <li key={k}>{t(k)}</li>)}</ol>}
        {err && <div className="error" role="alert">{err}</div>}
        {state === "ask" && <button className="btn primary lg block" onClick={turnOn} disabled={busy}><Icon name="bell" />{t("enableNotify")}</button>}
        {state === "denied" && <button className="btn primary lg block" onClick={() => location.reload()}><Icon name="refresh" />{t("notifyCheckAgain")}</button>}
        {state === "unsupported" && <button className="btn ghost block" onClick={skip}>{t("continueWithoutNotify")}</button>}
        <button className="btn ghost small gate-out" onClick={signOut}><Icon name="logout" size={16} />{t("signOut")}</button>
      </div>
    </Layout>
  );
}
