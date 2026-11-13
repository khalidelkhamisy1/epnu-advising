import { ReactNode } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";
import { forgetDevice } from "../push";
import AppActions from "./AppActions";

export function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  const { session } = useAuth();
  const next = lang === "ar" ? "en" : "ar";
  return (
    <button
      className="btn ghost small"
      onClick={() => {
        setLang(next);
        if (session) supabase.rpc("set_lang", { l: next });
      }}
      aria-label={t("switchLang")}
    >
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { session } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/pharmacy-logo.png" alt="" className="logo" />
          <div>
            <div className="brand-title">{t("appName")}</div>
            <div className="brand-sub">{t("faculty")}</div>
          </div>
        </div>
        <div className="top-actions">
          <AppActions />
          <LangSwitch />
          {session && (
            <button className="btn ghost small" onClick={async () => { await forgetDevice(); await supabase.auth.signOut(); }}>
              {t("signOut")}
            </button>
          )}
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

export function StatusBadge({ status }: { status: "open" | "answered" | "closed" }) {
  const { t } = useI18n();
  return <span className={`badge ${status}`}>{t(status)}</span>;
}
