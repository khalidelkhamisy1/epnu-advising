import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Course { id: number; cohort: string; name: string }
const ORDER = ["First Year", "Second Year", "Third Year", "Fourth Year"];

/** The student's registered courses (0013 set_my_courses). Shown once after first login, then from "My courses". */
export default function MyCourses({ onSaved }: { onSaved?: () => void }) {
  const { t } = useI18n();
  const { profile } = useAuth();
  const [all, setAll] = useState<Course[] | null>(null);
  const [myCohort, setMyCohort] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const [c, mine, me] = await Promise.all([
        supabase.from("courses").select("id, cohort, name").order("name"),
        supabase.from("student_courses").select("course_id"),
        supabase.from("students").select("cohort").eq("id", profile?.student_id ?? "").maybeSingle(),
      ]);
      if (c.error || mine.error) return setMsg({ ok: false, text: t("error") });
      setAll((c.data as Course[]) ?? []);
      setPicked(new Set((mine.data ?? []).map((r: { course_id: number }) => r.course_id)));
      setMyCohort(me.data?.cohort ?? "");
    })();
  }, [profile?.student_id]);

  const toggle = (id: number) =>
    setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function save() {
    if (!picked.size) return setMsg({ ok: false, text: t("pickOneCourse") });
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc("set_my_courses", { p_course_ids: [...picked] });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: t("error") });
    setMsg({ ok: true, text: t("saved") });
    onSaved?.();
  }

  if (all === null) return <div className="card">{msg ? <div className="error" role="alert">{msg.text}</div> : t("loading")}</div>;
  // own year first, then the others in year order
  const rank = (co: string) => (co === myCohort ? -1 : ORDER.includes(co) ? ORDER.indexOf(co) : 99);
  const cohorts = [...new Set(all.map((c) => c.cohort))].sort((a, b) => rank(a) - rank(b));
  return (
    <section className="card wide stack">
      <h2>{t("myCoursesTitle")}</h2>
      <p className="muted">{t("myCoursesIntro")}</p>
      {cohorts.map((co) => (
        <fieldset key={co} className="course-group">
          <legend>{co}{co === myCohort && <span className="muted"> · {t("myYear")}</span>}</legend>
          {all.filter((c) => c.cohort === co).map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} /> {c.name}
            </label>
          ))}
        </fieldset>
      ))}
      {msg && <div className={msg.ok ? "ok" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
      <button className="btn primary" disabled={busy} onClick={save}>{t("saveCourses")} ({picked.size})</button>
    </section>
  );
}
