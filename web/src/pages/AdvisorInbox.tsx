import { useEffect, useRef, useState } from "react";
import Icon from "../components/Icon";
import RequestList from "../components/RequestList";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { ESCALATE_HOURS, isCourseKind, isOverdue, Kind, NEW_KINDS } from "../kinds";
import { withUnread } from "../threads";
import { EXPORT_LIMIT, exportRequests } from "../exportCsv";
import { myGroupCodes, overdueColumn, supabase, Thread } from "../supabase";
import { usePoll } from "../usePoll";

const PAGE = 100;

/** scope "mine": threads of the groups this staff member advises (also for the admin, who can read everything).
 *  scope "all": admin view of every thread, with a group filter and paging. */
export default function AdvisorInbox({ scope = "mine" }: { scope?: "mine" | "all" }) {
  const { t } = useI18n();
  const { profile, session } = useAuth();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [filter, setFilter] = useState<"all" | "overdue" | Thread["status"]>("open");
  const [groups, setGroups] = useState<string[]>([]);
  const [group, setGroup] = useState("");
  const [kind, setKind] = useState<"all" | Kind>("all");
  const [note, setNote] = useState("");
  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(false);
  const [box, setBox] = useState<"tasks" | "fyi">("tasks");
  const [coord, setCoord] = useState<Set<number>>(new Set());   // threads that reach me as coordinator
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
    const col = await overdueColumn();
    let q = supabase.from("threads").select("*, students!inner(name, group_code)")
      .order("updated_at", { ascending: false }).range(0, pages * PAGE);       // one extra row tells if there is more
    if (scope === "mine" || group) q = q.in("students.group_code", wanted);
    if (filter === "overdue") q = q.eq("status", "open").lt(col, new Date(Date.now() - ESCALATE_HOURS * 3600e3).toISOString());
    else if (filter !== "all") q = q.eq("status", filter);
    if (kind !== "all") q = q.eq("kind", kind);
    const { data, error } = await q;
    if (my !== seq.current) return;
    setErr(!!error);
    let list = (data as Thread[]) ?? [];
    let mineAsCoord = new Set<number>();
    if (scope === "mine") {            // requests that reach me as attendance / course coordinator (0018)
      if (profile?.staff_name) {
        let q2 = supabase.from("threads").select("*, students!inner(name, group_code), thread_staff!inner(staff_name)")
          .eq("thread_staff.staff_name", profile.staff_name)
          .order("updated_at", { ascending: false }).range(0, pages * PAGE);
        if (filter === "overdue") q2 = q2.eq("status", "open").lt(col, new Date(Date.now() - ESCALATE_HOURS * 3600e3).toISOString());
        else if (filter !== "all") q2 = q2.eq("status", filter);
        if (kind !== "all") q2 = q2.eq("kind", kind);
        const r2 = await q2;
        if (my !== seq.current) return;
        if (r2.error) setErr(true);
        const extra = (r2.data as Thread[]) ?? [];
        mineAsCoord = new Set(extra.map((x) => x.id));
        const seen = new Set(list.map((x) => x.id));
        list = [...list, ...extra.filter((x) => !seen.has(x.id))].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      }
    }
    setMore(list.length > pages * PAGE);
    const page = await withUnread(list.slice(0, pages * PAGE), session?.user.id);
    if (my !== seq.current) return;
    setCoord(mineAsCoord);
    setThreads(page);
    setLoading(false);
  }
  useEffect(() => { load(); }, [filter, kind, group, pages, scope, profile?.staff_name]);
  usePoll(() => load(true));

  async function exportKind(k: Exclude<Kind, "question" | "support">) {   // support stays out of exports (private)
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

  // admin: delete a whole conversation from the list (0017 allows only the admin)
  async function del(th: Thread) {
    if (!window.confirm(t("confirmDeleteThread"))) return;
    setNote("");
    const { data, error } = await supabase.from("threads").delete().eq("id", th.id).select("id");
    if (error || !data?.length) return setNote(t("error"));
    setThreads((l) => (l ?? []).filter((x) => x.id !== th.id));
    setNote(t("threadDeleted"));
  }

  // 0030: a request a coordinator leads is "for information" for the group advisor, until the student waits 48 h
  const fyi = (x: Thread) => scope === "mine" && !!x.routed && !coord.has(x.id) && !isOverdue(x);
  const shown = threads && threads.filter((x) => (box === "fyi") === fyi(x));
  const nFyi = threads ? threads.filter(fyi).length : 0;
  const statuses: { k: typeof filter; label: Key }[] =
    [{ k: "open", label: "stOpenAdvisor" }, { k: "answered", label: "answered" }, { k: "closed", label: "closed" }, { k: "all", label: "all" }];
  if (scope === "all") statuses.splice(1, 0, { k: "overdue", label: "overdueFilter" });   // escalation view (0019)
  const kinds: { k: typeof kind; label: Key }[] = [{ k: "all", label: "kindAll" }, ...NEW_KINDS.map((x) => ({ k: x.k, label: x.label }))];
  return (
    <div className="page">
      <div className="page-head">
        <h1>{scope === "all" ? t("adminThreads") : t("inbox")}</h1>
        <button className="icon-btn" onClick={() => load()} aria-label={t("refresh")} style={{ color: "var(--navy)" }}><Icon name="refresh" /></button>
      </div>
      {scope === "mine" && groups.length > 0 && <p className="hint">{t("group")}: {groups.join(" · ")}</p>}
      {scope === "mine" && (
        <div className="segmented box-tabs" role="group" aria-label={t("inbox")}>
          <button aria-pressed={box === "tasks"} onClick={() => setBox("tasks")}>{t("tabTasks")}</button>
          <button aria-pressed={box === "fyi"} onClick={() => setBox("fyi")}>{t("tabFyi")}{nFyi > 0 && <span className="box-n num">{nFyi}</span>}</button>
        </div>
      )}
      {box === "fyi" && scope === "mine" && <p className="hint">{t("fyiHint")}</p>}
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
      {(kind === "absence" || isCourseKind(kind)) && (
        <button className="btn" onClick={() => exportKind(kind)}><Icon name="download" />{t("exportCsv")}</button>
      )}
      {note && <p className="notice">{note}</p>}
      {err && <div className="error" role="alert">{t("error")}</div>}
      <section className="card flush">
        <RequestList threads={loading ? null : shown} onDelete={profile?.role === "admin" ? del : undefined} empty={
          box === "fyi" ? <div className="empty"><b>{t("fyiEmpty")}</b></div> :
          <div className="empty"><span className="ico"><Icon name="check" size={26} /></span>
            <b>{t("inboxEmpty")}</b><span>{t("inboxEmptyHint")}</span></div>} />
      </section>
      {more && <button className="btn block" onClick={() => setPages(pages + 1)}>{t("loadMore")}</button>}
      <p className="hint">{t("retentionNote")}</p>
    </div>
  );
}
