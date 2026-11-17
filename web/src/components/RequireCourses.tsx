import { ReactNode, useEffect, useState } from "react";
import { supabase } from "../supabase";
import { useI18n } from "../i18n";
import Icon from "./Icon";
import Layout from "./Layout";
import MyCourses from "../pages/MyCourses";

/** Students pick their registered courses before anything else (owner, 2026-11-16). Shown only while the student has
 *  no course at all; editing later stays on More > My courses. A load error lets the student in rather than locking out. */
export default function RequireCourses({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<"checking" | "need" | "ok">("checking");

  useEffect(() => {
    supabase.from("student_courses").select("course_id", { count: "exact", head: true }).then(({ count, error }) => {
      setState(!error && count === 0 ? "need" : "ok");
    });
  }, []);

  if (state === "ok") return <>{children}</>;
  if (state === "checking") return <Layout><div className="skeleton" style={{ height: 240 }} /></Layout>;
  return (
    <Layout>
      <div className="stack gate-courses">
        <div className="card stack gate">
          <span className="gate-hero"><Icon name="book" size={30} /></span>
          <h1>{t("coursesGateTitle")}</h1>
          <p className="muted">{t("coursesGateWhy")}</p>
        </div>
        <MyCourses embedded onSaved={() => setState("ok")} />
      </div>
    </Layout>
  );
}
