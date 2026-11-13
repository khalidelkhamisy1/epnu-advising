import { useEffect, useRef, useState } from "react";
import Icon from "../components/Icon";
import RequestList from "../components/RequestList";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { withUnread } from "../threads";
import { EXPORT_LIMIT, exportRequests } from "../exportCsv";
import { myGroupCodes, supabase, Thread } from "../supabase";
import { usePoll } from "../usePoll";

const PAGE = 100;

/** scope "mine": threads of the groups this staff member advises (also for the admin, who can read everything).
 *  scope "all": admin view of every thread, with a group filter and paging. */
export default function AdvisorInbox({ scope = "mine" }: { scope?: "mine" | "all" }) {
  const { t } = useI18n();
  const { profile, session } = useAuth();
  const [threads, setThreads] = useState<Thread[] | null>(null);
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
    const page = await withUnread(list.slice(0, pages * PAGE), session?.user.id);
    if (my !== seq.current) return;
    setThreads(page);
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

  const statuses: { k: "open" | "answered" | "closed" | "all"; label: Key }[] =
    [{ k: "open", label: "stOpenAdvisor" }, { k: "answered", label: "answered" }, { k: "closed", label: "closed" }, { k: "all", label: "all" }];
  const kinds: { k: typeof kind; label: Key }[] =
    [{ k: "all", label: "kindAll" }, { k: "absence", label: "kindAbsence" }, { k: "regrade", label: "kindRegrade" }, { k: "question", label: "kindQuestion" }];
  return (
    <div className="page">
      <div className="page-head">
        <h1>{scope === "all" ? t("adminThreads") : t("inbox")}</h1>
        <button className="icon-btn" onClick={() => load()} aria-label={t("refresh")} style={{ color: "var(--navy)" }}><Icon name="refresh" /></button>
      </div>
      {scope === "mine" && groups.length > 0 && <p className="hint">{t("group")}: {groups.join(" · ")}</p>}
      <div className="segmented" role="group" aria-label={t("inbox")}>
        {statuses.map((s) => (
          <button key={s.k} aria-pressed={filter === s.k} onClick={() => { setFilter(s.k); setPages(1); }}>{t(s.label)}</button>
        ))}
      </div>
      <div className="row between">
        <div className="chips" role="group" aria-label={t("typeFilter")}>
          {kinds.map((k) => (
            <button key={k.k} className="chip" aria-pressed={kind === k.k} onClick={() => { setKind(k.k); setPages(1); }}>{t(k.label)}</button>
          ))}
        </div>
        {scope === "all" && (
          <select aria-label={t("group")} value={group} onChange={(e) => { setGroup(e.target.value); setPages(1); }} style={{ width: "auto" }}>
            <option value="">{t("all")}</option>
            {groups.map((g) => <option key={g}>{g}</option>)}
          </select>
        )}
      </div>
      {(kind === "absence" || kind === "regrade") && (
        <button className="btn" onClick={() => exportKind(kind)}><Icon name="download" />{t("exportCsv")}</button>
      )}
      {note && <p className="notice">{note}</p>}
      {err && <div className="error" role="alert">{t("error")}</div>}
      <section className="card flush">
        <RequestList threads={loading ? null : threads} empty={
          <div className="empty"><span className="ico"><Icon name="check" size={26} /></span>
            <b>{t("inboxEmpty")}</b><span>{t("inboxEmptyHint")}</span></div>} />
      </section>
      {more && <button className="btn block" onClick={() => setPages(pages + 1)}>{t("loadMore")}</button>}
      <p className="hint">{t("retentionNote")}</p>
    </div>
  );
}
