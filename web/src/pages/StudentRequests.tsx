import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Icon from "../components/Icon";
import RequestList from "../components/RequestList";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { Thread } from "../supabase";
import { myThreads } from "../threads";
import { usePoll } from "../usePoll";

type F = "all" | "open" | "answered" | "closed";

export default function StudentRequests() {
  const { t } = useI18n();
  const { session } = useAuth();
  const [all, setAll] = useState<Thread[] | null>(null);
  const [f, setF] = useState<F>("all");
  const loc = useLocation();
  const [toast, setToast] = useState(!!(loc.state as { sent?: boolean } | null)?.sent);   // 0033: split per course
  useEffect(() => { if (toast) { const h = setTimeout(() => setToast(false), 5000); return () => clearTimeout(h); } }, [toast]);
  const load = async () => { const l = await myThreads(session?.user.id); if (l) setAll(l); };
  useEffect(() => { load(); }, [session?.user.id]);
  usePoll(load);

  const shown = all && (f === "all" ? all : all.filter((x) => x.status === f));
  const labels: Record<F, Key> = { all: "all", open: "open", answered: "answered", closed: "closed" };
  return (
    <div className="page">
      <div className="page-head"><h1>{t("navRequests")}</h1></div>
      <div className="segmented" role="group" aria-label={t("navRequests")}>
        {(Object.keys(labels) as F[]).map((k) => (
          <button key={k} aria-pressed={f === k} onClick={() => setF(k)}>{t(labels[k])}</button>
        ))}
      </div>
      <section className="card flush">
        <RequestList threads={shown} empty={
          <div className="empty"><span className="ico"><Icon name="inbox" size={26} /></span>
            <b>{t("noRequestsYet")}</b><span>{t("noRequestsHint")}</span></div>} />
      </section>
      {toast && <div className="toast" role="status" onClick={() => setToast(false)}>{t("sentSplit")}</div>}
      <Link to="/new" className="fab"><Icon name="plus" />{t("newRequest")}</Link>
    </div>
  );
}
