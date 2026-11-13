import { FormEvent, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

// First sign-in: keep the initial password or change it (memory/login-scheme.md).
export default function FirstLogin() {
  const { t } = useI18n();
  const { profile, reloadProfile } = useAuth();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);   // password already changed; only the finish step is left

  async function finish() {
    const { error } = await supabase.rpc("finish_first_login");
    if (error) throw error;
    await reloadProfile();                          // newest request wins (auth.tsx seq), so this result sticks
  }

  async function change(e: FormEvent) {
    e.preventDefault();
    setErr("");
    if (pw.length < 8) return setErr(t("tooShort"));
    if (pw !== pw2) return setErr(t("mismatch"));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      setErr(t("error"));
      return setBusy(false);
    }
    setChanged(true);
    try {
      await finish();
    } catch {
      setErr(t("pwChangedFinish"));
    }
    setBusy(false);
  }

  async function keepOrContinue() {
    setBusy(true);
    setErr("");
    try {
      await finish();
    } catch {
      setErr(changed ? t("pwChangedFinish") : t("error"));
    }
    setBusy(false);
  }

  if (changed)
    return (
      <div className="card narrow stack">
        <h2>{t("firstTitle")}</h2>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy} onClick={keepOrContinue}>{t("continue")}</button>
      </div>
    );

  return (
    <div className="card narrow">
      <h2>{t("firstTitle")}</h2>
      {profile?.role === "student" && <p className="muted">{t("firstBody")}</p>}
      <form onSubmit={change} className="stack">
        <label>
          {t("newPassword")}
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" dir="ltr" />
        </label>
        <label>
          {t("repeatPassword")}
          <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" dir="ltr" />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{t("change")}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={keepOrContinue}>{t("keep")}</button>
        </div>
      </form>
    </div>
  );
}
