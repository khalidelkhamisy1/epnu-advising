import { Link } from "react-router-dom";
import AppActions from "../components/AppActions";
import Icon from "../components/Icon";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { forgetDevice } from "../push";
import { supabase } from "../supabase";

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
  const who = student ? profile?.student_id : profile?.staff_name;

  return (
    <div className="page">
      <div className="page-head"><h1>{t("navMore")}</h1></div>
      <section className="card row" style={{ gap: "var(--s3)" }}>
        <span className="avatar"><Icon name="user" /></span>
        <div className="grow"><b dir="auto">{who}</b><div className="hint">{t(student ? "student" : profile?.role === "admin" ? "navAdmin" : "advisor")}</div></div>
      </section>

      <section className="card flush">
        <ul className="menu-list">
          {student && <li><Link to="/my-courses"><Icon name="book" className="ico" />{t("navMyCourses")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
          {!student && <li><Link to="/duties"><Icon name="briefcase" className="ico" />{t("navDuties")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
          {profile?.role === "admin" && <li><Link to="/admin"><Icon name="shield" className="ico" />{t("navAdmin")}<Icon name="chevron" size={18} className="chev val" /></Link></li>}
        </ul>
      </section>

      <h2 className="group-title">{t("appSection")}</h2>
      <section className="card flush">
        <ul className="menu-list">
          <AppActions />
          <li><button onClick={switchLang}><Icon name="globe" className="ico" />{t("language")}<span className="val">{lang === "ar" ? "English" : "العربية"}</span></button></li>
        </ul>
      </section>

      <h2 className="group-title">{t("account")}</h2>
      <section className="card flush">
        <ul className="menu-list">
          <li><button className="danger" onClick={async () => { await forgetDevice(); await supabase.auth.signOut(); }}>
            <Icon name="logout" className="ico" />{t("signOut")}</button></li>
        </ul>
      </section>
      <p className="hint" style={{ textAlign: "center" }}>{t("retentionNote")}</p>
    </div>
  );
}
