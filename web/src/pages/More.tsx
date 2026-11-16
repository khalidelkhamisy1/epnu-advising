import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppActions from "../components/AppActions";
import DevCredit from "../components/DevCredit";
import { NotifyTipRow } from "../components/NotifyTips";
import NudgePrefs from "../components/NudgePrefs";
import Icon from "../components/Icon";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { forgetDevice } from "../push";
import { getTheme, nextTheme, setTheme, useTheme } from "../theme";
import { supabase } from "../supabase";
import { waLocal, WhatsappForm } from "../whatsapp";

/** Everything that is not one of the four main places: courses / duties / admin, app settings, account. */
export default function More() {
  const { t, lang, setLang } = useI18n();
  const { profile, session } = useAuth();
  const student = profile?.role === "student";
  const switchLang = () => {
    const next = lang === "ar" ? "en" : "ar";
    setLang(next);
    if (session) supabase.rpc("set_lang", { l: next });
  };
  const who = student ? profile?.student_id : profile?.role === "dean" ? t("roleDean") : profile?.staff_name;
  const [wa, setWa] = useState<string | null>(null);          // my WhatsApp number (staff, 0022)
  const [editWa, setEditWa] = useState(false);
  const [waOn, setWaOn] = useState(true);                      // students see my WhatsApp link (0031)
  const [waErr, setWaErr] = useState(false);
  const { theme } = useTheme();                                   // shared with the app-bar button
  const cycleTheme = () => setTheme(nextTheme(getTheme()));       // read fresh: quick taps each move one step
  useEffect(() => {
    if (student || !profile?.staff_name) return;
    supabase.from("staff_contacts").select("whatsapp, whatsapp_on").eq("staff_name", profile.staff_name).maybeSingle()
      .then(({ data }) => { const r = data as { whatsapp: string; whatsapp_on: boolean } | null;
        setWa(r?.whatsapp ?? null); setWaOn(r?.whatsapp_on ?? true); });
  }, [profile?.staff_name, student]);

  async function flipWa() {
    const next = !waOn;
    setWaOn(next); setWaErr(false);
    const { error } = await supabase.rpc("set_my_whatsapp_on", { p_on: next });
    if (error) { setWaOn(!next); setWaErr(true); }
  }

  return (
    <div className="page">
      <div className="page-head"><h1>{t("navMore")}</h1></div>
      <section className="card row" style={{ gap: "var(--s3)" }}>
        <span className="avatar"><Icon name="user" /></span>
        <div className="grow"><b dir="auto">{who}</b><div className="hint">{t(student ? "student" : profile?.role === "admin" ? "navAdmin" : profile?.role === "dean" ? "faculty" : "advisor")}</div></div>
      </section>

      <section className="card flush">
        <ul className="menu-list">
          {student && <li><Link to="/my-courses"><Icon name="book" className="ico" />{t("navMyCourses")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
          {!student && profile?.role !== "dean" && <li><Link to="/duties"><Icon name="briefcase" className="ico" />{t("navDuties")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
          {!student && profile?.staff_name && (
            <li><button onClick={() => setEditWa((v) => !v)} aria-expanded={editWa}><Icon name="whatsapp" className="ico" />{t("whatsappNumber")}
              <span className="val" dir="ltr">{wa ? waLocal(wa) : "—"}</span></button></li>
          )}
          {!student && profile?.staff_name && wa && (
            <li><button role="switch" aria-checked={waOn} onClick={flipWa} className="switch-row">
              <span className="grow"><span className="switch-label">{t("waContact")}</span>
                <span className="hint">{t(waOn ? "waContactOn" : "waContactOff")}</span></span>
              <span className="switch" aria-hidden="true" />
            </button></li>
          )}
          {profile?.role === "admin" && <li><Link to="/admin"><Icon name="shield" className="ico" />{t("navAdmin")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
        </ul>
      </section>

      {waErr && <div className="error" role="alert">{t("error")}</div>}
      {editWa && (
        <section className="card">
          <WhatsappForm current={wa} onSaved={(n) => { setWa(n); setEditWa(false); }} onCancel={() => setEditWa(false)} />
        </section>
      )}

      <h2 className="group-title">{t("appSection")}</h2>
      <section className="card flush">
        <ul className="menu-list">
          <AppActions />
          {profile?.role !== "dean" && <NotifyTipRow />}
          <li><button onClick={cycleTheme}><Icon name="moon" className="ico" />{t("appearance")}
            <span className="val">{t(theme === "auto" ? "themeAuto" : theme === "light" ? "themeLight" : "themeDark")}</span></button></li>
          <li><button onClick={switchLang}><Icon name="globe" className="ico" />{t("language")}<span className="val">{lang === "ar" ? "English" : "العربية"}</span></button></li>
        </ul>
      </section>

      {!student && profile?.staff_name && <NudgePrefs />}

      <h2 className="group-title">{t("account")}</h2>
      <section className="card flush">
        <ul className="menu-list">
          <li><button className="danger" onClick={async () => { await forgetDevice(); await supabase.auth.signOut(); }}>
            <Icon name="logout" className="ico" />{t("signOut")}</button></li>
        </ul>
      </section>
      <p className="hint" style={{ textAlign: "center" }}>{t("retentionNote")}</p>
      <DevCredit full />
    </div>
  );
}
