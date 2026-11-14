import { useI18n } from "../i18n";

// Developer credit (owner, 2026-11-14): quiet, never in the way. "line" = one short line (login, side navigation);
// "full" = name and post (bottom of More). The loading screen in index.html carries the same text.
export default function DevCredit({ full = false, className = "" }: { full?: boolean; className?: string }) {
  const { t } = useI18n();
  if (!full)
    return <p className={`dev-credit ${className}`}>{t("devBy")} <b>{t("devName")}</b></p>;
  return (
    <footer className={`dev-credit full ${className}`}>
      <span className="dev-label">{t("devBy")}</span>
      <b>{t("devName")}</b>
      <span>{t("devPost")}</span>
    </footer>
  );
}
