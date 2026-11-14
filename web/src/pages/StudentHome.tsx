import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import RequestList from "../components/RequestList";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { supabase, Thread } from "../supabase";
import { myThreads } from "../threads";
import { usePoll } from "../usePoll";
import { useStaffWhatsapp, WaLink } from "../whatsapp";

interface Me { id: string; name: string | null; group_code: string | null; cohort: string }
interface CourseStaff { course: string; coordinator: string | null; attendance: string | null }
interface Ann { id: number; title: string; body: string; created_at: string }

/** Student home: who I am and who advises me, the one big action, my latest requests, then announcements. */
export default function StudentHome() {
  const { t, lang } = useI18n();
  const { profile, session } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [advisors, setAdvisors] = useState<string[]>([]);
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [staff, setStaff] = useState<CourseStaff[] | null>(null);
  const [groupLink, setGroupLink] = useState<string | null>(null);   // my group's WhatsApp group (0026)

  async function load() {
    const sid = profile?.student_id;
    if (!sid) return;
    const { data: s } = await supabase.from("students").select("id, name, group_code, cohort").eq("id", sid).maybeSingle();
    setMe(s as Me);
    if (s?.group_code) {
      const [ga, gl, a] = await Promise.all([
        supabase.from("group_advisors").select("staff_name").eq("group_code", s.group_code),
        supabase.from("group_links").select("whatsapp_url").eq("group_code", s.group_code).maybeSingle(),
        supabase.from("announcements").select("id, title, body, created_at").eq("group_code", s.group_code)
          .order("created_at", { ascending: false }).limit(5),
      ]);
      setAdvisors(((ga.data as { staff_name: string }[]) ?? []).map((r) => r.staff_name));
      setAnns((a.data as Ann[]) ?? []);
      if (!gl.error) setGroupLink((gl.data as { whatsapp_url: string } | null)?.whatsapp_url ?? null);
    }
    setThreads((await myThreads(session?.user.id, 3)) ?? []);
    const cs = await supabase.rpc("my_course_staff");
    if (!cs.error) setStaff((cs.data as CourseStaff[]) ?? []);   // on error keep the last list (verifier F5)
  }
  useEffect(() => { load(); }, [profile?.student_id]);
  usePoll(async () => { const l = await myThreads(session?.user.id, 3); if (l) setThreads(l); });

  const split = (s: string | null) => (s ? s.split("، ").filter(Boolean) : []);
  const wa = useStaffWhatsapp([...advisors, ...(staff ?? []).flatMap((c) => [...split(c.coordinator), ...split(c.attendance)])]);
  const people = (s: string | null) => split(s).length === 0 ? "—" : split(s).map((n, i) => (
    <span key={n} className="staff-name">{i > 0 && "، "}{n} <WaLink name={n} map={wa} /></span>));
  const first = (me?.name ?? "").split(" ")[0];
  return (
    <div className="page">
      <section className="hello">
        <div>
          <h1>{t("hello")}{first ? ` ${first}` : ""}</h1>
          <p className="sub">{me ? `${me.id} · ${t("group")} ${me.group_code ?? "-"} · ${me.cohort}` : " "}</p>
        </div>
        {advisors.length > 0 && (
          <div className="advisors" aria-label={t("myAdvisors")}>{advisors.map((a) => <span key={a}>{a}<WaLink name={a} map={wa} /></span>)}</div>
        )}
        {groupLink && (
          <a className="group-wa" href={groupLink} target="_blank" rel="noopener noreferrer">
            <span className="group-wa-ico"><Icon name="whatsapp" size={20} /></span>
            <span className="group-wa-text"><b>{t("groupChat")}</b><small>{t("groupChatHint")} <span dir="ltr">{me?.group_code}</span></small></span>
            <span className="group-wa-go">{t("join")}<Icon name="chevron" size={16} className="chev" /></span>
          </a>
        )}
        <Link to="/new" className="btn primary lg block"><Icon name="plus" />{t("newRequest")}</Link>
      </section>

      <section className="card">
        <div className="section-head"><h3>{t("latestRequests")}</h3>{!!threads?.length && <Link to="/requests">{t("seeAll")}</Link>}</div>
        <RequestList threads={threads} compact empty={
          <div className="empty"><span className="ico"><Icon name="inbox" size={26} /></span>
            <b>{t("noRequestsYet")}</b><span>{t("noRequestsHint")}</span></div>} />
      </section>

      <section className="card">
        <div className="section-head"><h3>{t("courseStaff")}</h3><Link to="/my-courses">{t("navMyCourses")}</Link></div>
        {staff === null ? <div className="skeleton" style={{ height: 56 }} />
          : staff.length === 0 ? <p className="muted">{t("courseStaffEmpty")}</p> : (
            <ul className="course-staff">
              {staff.map((c) => (
                <li key={c.course}>
                  <b dir="ltr">{c.course}</b>
                  <span><span className="muted">{t("courseCoordinator")}:</span> {people(c.coordinator)}</span>
                  <span><span className="muted">{t("attendanceCoordinator")}:</span> {people(c.attendance)}</span>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="card">
        <div className="section-head"><h3>{t("announcements")}</h3></div>
        {anns.length === 0 ? <p className="muted">{t("noAnnouncements")}</p> : anns.map((a) => (
          <article key={a.id} className="ann">
            <div className="row between"><strong>{a.title}</strong><time className="hint">{fmtDate(a.created_at, lang)}</time></div>
            <p dir="auto">{a.body}</p>
          </article>
        ))}
      </section>

      <Link to="/office-hours" className="btn block"><Icon name="calendar" />{t("officeHoursCta")}</Link>
    </div>
  );
}
