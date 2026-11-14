import { useState } from "react";
import { Key, useI18n } from "../i18n";
import { isIOS, isStandalone } from "../push";
import Icon from "./Icon";

// Pop-up (heads-up) notifications (owner, 2026-11-14). A website cannot switch a mobile's "pop on screen" setting on;
// the person does it once in the device settings. These are the steps, per platform. Desktop shows pop-ups already.
export type Platform = "android" | "ios" | null;
export const platform = (): Platform =>
  /android/i.test(navigator.userAgent) ? "android" : isIOS() ? "ios" : null;

const STEPS: Record<Exclude<Platform, null>, Key[]> = {
  android: ["popAndroid1", "popAndroid2", "popAndroid3", "popAndroid4"],
  ios: ["popIOS1", "popIOS2", "popIOS3"],
};

export function NotifyTipSteps({ p }: { p: Exclude<Platform, null> }) {
  const { t } = useI18n();
  return (
    <ol className="gate-steps">
      {STEPS[p].map((k) => <li key={k}>{t(k === "popAndroid1" && isStandalone() ? "popAndroid1App" : k)}</li>)}
    </ol>
  );
}

const SEEN_KEY = "popTipSeen";
export const tipSeen = () => { try { return !!localStorage.getItem(SEEN_KEY); } catch { return true; } };

/** Shown once, right after notifications are turned on. */
export function NotifyTipSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const p = platform();
  if (!p) return null;
  const close = () => { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* ignore */ } onClose(); };
  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="install-sheet" role="dialog" aria-modal="true" aria-labelledby="pop-title" onClick={(e) => e.stopPropagation()}>
        <span className="gate-hero"><Icon name="bell" size={28} /></span>
        <h2 id="pop-title">{t("popTitle")}</h2>
        <p className="muted">{t(p === "android" ? "popWhyAndroid" : "popWhyIOS")}</p>
        <NotifyTipSteps p={p} />
        <div className="install-actions"><button className="btn primary lg block" onClick={close}>{t("popDone")}</button></div>
      </div>
    </div>
  );
}

/** "More" row: open the same steps any time. Hidden on desktop. */
export function NotifyTipRow() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const p = platform();
  if (!p) return null;
  return (
    <>
      <li><button onClick={() => setOpen((v) => !v)} aria-expanded={open}><Icon name="bell" className="ico" />{t("popRow")}
        <Icon name="chevron" size={18} className={`chev val${open ? " open" : ""}`} /></button></li>
      {open && <li className="menu-note"><NotifyTipSteps p={p} /></li>}
    </>
  );
}
