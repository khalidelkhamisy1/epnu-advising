import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { supabase } from "../supabase";
import { isDark, setTheme, useTheme } from "../theme";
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

/** One tap between light and dark from the app bar (owner, 2026-11-13); "auto" stays in More → Appearance. */
export function ThemeToggle() {
  const { t } = useI18n();
  const { dark } = useTheme();
  return (
    <button type="button" className="icon-btn theme-btn" onClick={() => setTheme(isDark() ? "light" : "dark")}
      aria-label={t(dark ? "themeToLight" : "themeToDark")} title={t(dark ? "themeToLight" : "themeToDark")}>
      <Icon name={dark ? "sun" : "moon"} size={20} />
    </button>
  );
}

/** Compact app bar: identity + the light/dark button. Install, notifications, language and sign-out live on "More". */
export default function Layout({ children, full = false }: { children: ReactNode; full?: boolean }) {
  const { t } = useI18n();
  const { session } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand" aria-label={t("appName")}>
          <img src="/pharmacy-logo-sm.webp" alt="" className="logo" width={36} height={36} />
          <div>
            <div className="brand-title">{t("appName")}</div>
            <div className="brand-sub">{t("tagline")}</div>
          </div>
        </Link>
        <div className="top-actions">{!session && <LangSwitch className="btn ghost small" />}<ThemeToggle /></div>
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
  const k = kindOf(kind);
  return <span className={`type-tag ${k.k}`}>{t(k.label)}</span>;
}

export function AbsenceDecisionBadge({ decision }: { decision: "accepted" | "rejected" }) {
  const { t } = useI18n();
  return decision === "accepted"
    ? <span className="badge answered">{t("absenceAccepted")}</span>
    : <span className="badge late">{t("absenceRejected")}</span>;
}
