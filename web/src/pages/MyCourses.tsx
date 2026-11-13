import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Course { id: number; cohort: string; name: string }
const ORDER = ["First Year", "Second Year", "Third Year", "Fourth Year"];

/** The student's registered courses (0013 set_my_courses). Asked the first time an absence / regrade request needs them
 *  (embedded in the new-request page), editable any time from More > My courses. Own year open, other years collapsed. */
export default function MyCourses({ onSaved, embedded = false }: { onSaved?: () => void; embedded?: boolean }) {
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
  const count = (co: string) => all.filter((c) => c.cohort === co && picked.has(c.id)).length;
  return (
    <div className="page">
      {!embedded && <div className="page-head"><h1>{t("navMyCourses")}</h1></div>}
      <p className="muted">{t("myCoursesIntro")}</p>
      {cohorts.map((co) => (
        <details key={co} className="details" open={co === myCohort || count(co) > 0}>
          <summary>
            <span className="grow">{co}{co === myCohort && <span className="muted"> · {t("myYear")}</span>}</span>
            {count(co) > 0 && <span className="count" style={{ background: "var(--blue)" }}>{count(co)}</span>}
          </summary>
          <fieldset className="course-group" style={{ border: 0 }}>
            <legend className="sr-only">{co}</legend>
            {all.filter((c) => c.cohort === co).map((c) => (
              <label key={c.id} className="check">
                <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} /> <span dir="ltr">{c.name}</span>
              </label>
            ))}
          </fieldset>
        </details>
      ))}
      {msg && <div className={msg.ok ? "ok" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
      <div className="sticky-actions">
        <button className="btn primary lg block" disabled={busy} onClick={save}>{t("saveCourses")} ({picked.size})</button>
      </div>
    </div>
  );
}
