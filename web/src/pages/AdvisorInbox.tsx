import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/Layout";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { EXPORT_LIMIT, exportRequests } from "../exportCsv";
import { myGroupCodes, supabase, Thread } from "../supabase";
import { usePoll } from "../usePoll";

const PAGE = 100;

/** scope "mine": threads of the groups this staff member advises (also for the admin, who can read everything).
 *  scope "all": admin view of every thread, with a group filter and paging. */
export default function AdvisorInbox({ scope = "mine" }: { scope?: "mine" | "all" }) {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [filter, setFilter] = useState<"all" | Thread["status"]>("open");
  const [groups, setGroups] = useState<string[]>([]);
  const [group, setGroup] = useState("");
  const [kind, setKind] = useState<"all" | "question" | "absence" | "regrade">("all");
  const [note, setNote] = useState("");
  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(false);
  const seq = useRef(0);                 // fast filter clicks: only the newest answer is shown

  async function load(quiet = false) {
    const my = ++seq.current;
    if (!quiet) setLoading(true);
    let codes: string[];
    if (scope === "mine") codes = await myGroupCodes(profile?.staff_name);
    else {
      const { data } = await supabase.from("groups").select("code").order("code");
      codes = ((data as { code: string }[]) ?? []).map((g) => g.code);
    }
    if (my !== seq.current) return;
    setGroups(codes);
    const wanted = group ? [group] : codes;
    let q = supabase.from("threads").select("*, students!inner(name, group_code)")
      .order("updated_at", { ascending: false }).range(0, pages * PAGE);       // one extra row tells if there is more
    if (scope === "mine" || group) q = q.in("students.group_code", wanted);
    if (filter !== "all") q = q.eq("status", filter);
    if (kind !== "all") q = q.eq("kind", kind);
    const { data, error } = await q;
    if (my !== seq.current) return;
    setErr(!!error);
    const list = (data as Thread[]) ?? [];
    setMore(list.length > pages * PAGE);
    setThreads(list.slice(0, pages * PAGE));
    setLoading(false);
  }
  useEffect(() => { load(); }, [filter, kind, group, pages, scope, profile?.staff_name]);
  usePoll(() => load(true));

  async function exportKind(k: "absence" | "regrade") {
    setNote("");
    try {
      const wanted = group ? [group] : scope === "mine" ? groups : null;
      const n = await exportRequests(k, wanted);
      if (!n) setNote(t("nothingToExport"));
      else if (n >= EXPORT_LIMIT) setNote(t("exportCapped"));
    } catch {
      setNote(t("error"));
    }
  }

  return (
    <div className="card wide">
      <div className="thread-head">
        <h2>{t("inbox")}{groups.length > 0 && scope === "mine" && <span className="muted"> · {groups.join(", ")}</span>}</h2>
        <div className="row">
          {scope === "all" && (
            <select aria-label={t("group")} value={group} onChange={(e) => { setGroup(e.target.value); setPages(1); }}>
              <option value="">{t("all")}</option>
              {groups.map((g) => <option key={g}>{g}</option>)}
            </select>
          )}
          {(["open", "answered", "closed", "all"] as const).map((f) => (
            <button key={f} className={`btn small ${filter === f ? "primary" : "ghost"}`} onClick={() => { setFilter(f); setPages(1); }}>{t(f)}</button>
          ))}
          <button className="btn ghost small" onClick={() => load()}>{t("refresh")}</button>
        </div>
      </div>
      <div className="row">
        <select aria-label={t("kindAll")} value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setPages(1); }}>
          <option value="all">{t("kindAll")}</option>
          <option value="question">{t("kindQuestion")}</option>
          <option value="absence">{t("kindAbsence")}</option>
          <option value="regrade">{t("kindRegrade")}</option>
        </select>
        {(kind === "absence" || kind === "regrade") && (
          <button className="btn ghost small" onClick={() => exportKind(kind)}>{t("exportCsv")}</button>
        )}
        <span className="muted small-note">{t("retentionNote")}</span>
      </div>
      {note && <p className="muted">{note}</p>}
      {err && <div className="error" role="alert">{t("error")}</div>}
      {loading ? <p className="muted">{t("loading")}</p> : threads.length === 0 ? <p className="muted">{t("noThreads")}</p> : (
        <ul className="list">
          {threads.map((th) => (
            <li key={th.id}>
              <Link to={`/thread/${th.id}`} className="list-link">
                <span className="list-title" dir="auto">{th.subject}<span className="muted"> — {th.students?.name} ({th.student_id})</span></span>
                <span className="list-meta"><StatusBadge status={th.status} /> {fmtDate(th.updated_at, lang)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more && <button className="btn ghost" onClick={() => setPages(pages + 1)}>{t("loadMore")}</button>}
    </div>
  );
}
