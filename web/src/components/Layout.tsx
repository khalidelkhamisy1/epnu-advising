import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";

export function LangSwitch({ className = "btn ghost small" }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  const { session } = useAuth();
  const next = lang === "ar" ? "en" : "ar";
  return (
    <button className={className} onClick={() => {
      setLang(next);
      if (session) supabase.rpc("set_lang", { l: next });
    }} aria-label={t("switchLang")}>
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}

/** Compact app bar: identity only. Install, notifications, language and sign-out live on the "More" page. */
export default function Layout({ children, full = false }: { children: ReactNode; full?: boolean }) {
  const { t } = useI18n();
  const { session } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand" aria-label={t("appName")}>
          <img src="/pharmacy-logo.png" alt="" className="logo" />
          <div>
            <div className="brand-title">{t("appName")}</div>
            <div className="brand-sub">{t("faculty")}</div>
          </div>
        </Link>
        {!session && <div className="top-actions"><LangSwitch className="btn ghost small" /></div>}
      </header>
      <main className={`content${full ? " full" : ""}`}>{children}</main>
    </div>
  );
}

const STATUS_ICON = { open: "clock", answered: "check", closed: "lock" } as const;

/** Same status, worded for the reader: a student waits for a reply, an advisor owes one. */
export function StatusBadge({ status }: { status: "open" | "answered" | "closed" }) {
  const { t } = useI18n();
  const { profile } = useAuth();
  const staff = profile?.role !== "student";
  const label: Key = status === "open" && staff ? "stOpenAdvisor" : status;
  return (
    <span className={`badge ${status === "open" && staff ? "needs" : status}`}>
      <Icon name={STATUS_ICON[status]} size={14} />
      {t(label)}
    </span>
  );
}

export function TypeTag({ kind }: { kind?: string | null }) {
  const { t } = useI18n();
  const k = kind === "absence" || kind === "regrade" ? kind : "question";
  const key: Key = k === "absence" ? "kindAbsence" : k === "regrade" ? "kindRegrade" : "kindQuestion";
  return <span className={`type-tag ${k}`}>{t(key)}</span>;
}
