import { FormEvent, useState } from "react";
import DevCredit from "../components/DevCredit";
import { LangSwitch } from "../components/Layout";
import { useI18n } from "../i18n";
import { loginEmail, supabase } from "../supabase";

export default function Login() {
  const { t } = useI18n();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(login), password });
    setBusy(false);
    if (!error) return;
    if (error.status === 429) setErr(t("tooManyLogins"));        // Supabase per-IP limit (shared campus Wi-Fi)
    else if (error.status === 400) setErr(t("badLogin"));
    else setErr(t("loginUnavailable"));
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logos">
          <img src="/epnu-logo.webp" alt="EPNU" width={72} height={72} />
          <img src="/pharmacy-logo.webp" alt="Faculty of Pharmacy" width={72} height={72} />
        </div>
        <h1>{t("appName")}</h1>
        <p className="muted">{t("tagline")}<br />{t("faculty")}</p>
        <form onSubmit={submit} className="stack">
          <label>
            {t("login")}
            <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required dir="ltr" />
          </label>
          <label>
            {t("password")}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password" required dir="ltr" />
          </label>
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn primary" disabled={busy}>{busy ? t("loading") : t("signIn")}</button>
          <p className="hint">{t("loginHint")}</p>
        </form>
        <div className="center"><LangSwitch /></div>
      </div>
      <DevCredit className="login-credit" />
    </div>
  );
}
