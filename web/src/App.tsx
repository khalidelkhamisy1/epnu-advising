import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { supabase } from "./supabase";
import Layout from "./components/Layout";
import { AuthProvider, useAuth } from "./auth";
import { I18nProvider, useI18n } from "./i18n";
import AdminHome from "./admin/AdminHome";
import Nav from "./components/Nav";
import AdvisorDuties from "./pages/AdvisorDuties";
import AdvisorGroup from "./pages/AdvisorGroup";
import AdvisorInbox from "./pages/AdvisorInbox";
import AdvisorStudent from "./pages/AdvisorStudent";
import { AdvisorOfficeHours, StudentOfficeHours } from "./pages/OfficeHours";
import FirstLogin from "./pages/FirstLogin";
import Login from "./pages/Login";
import MyCourses from "./pages/MyCourses";
import StudentHome from "./pages/StudentHome";
import ThreadPage from "./pages/ThreadPage";

/** A student must pick registered courses once (step 10) before using the site. */
function useHasCourses(active: boolean, uid?: string) {
  const [state, setState] = useState<"loading" | "yes" | "no" | "error">("loading");
  const check = () => {
    setState("loading");
    supabase.from("student_courses").select("course_id", { count: "exact", head: true })
      .then(({ count, error }) => setState(error ? "error" : count ? "yes" : "no"));
  };
  useEffect(() => { if (active) check(); }, [active, uid]);
  return { state: active ? state : "yes", check };
}

function Routed() {
  const { session, profile, profileState, loading, reloadProfile } = useAuth();
  const { t } = useI18n();
  const courses = useHasCourses(!!session && profile?.role === "student" && !profile.must_choose_password, session?.user.id);
  if (loading) return <div className="center pad">{t("loading")}</div>;
  if (!session) return <Login />;
  if (profileState === "loading" && !profile) return <Layout><div className="center pad">{t("loading")}</div></Layout>;
  if (profileState === "error")
    return (
      <Layout>
        <div className="card narrow stack">
          <div className="error" role="alert">{t("error")}</div>
          <button className="btn primary" onClick={reloadProfile}>{t("retry")}</button>
        </div>
      </Layout>
    );
  if (!profile) return <Layout><div className="card narrow">{t("noProfile")}</div></Layout>;
  if (profile.must_choose_password) return <Layout><FirstLogin /></Layout>;
  const student = profile.role === "student";
  if (student && courses.state === "loading") return <Layout><div className="center pad">{t("loading")}</div></Layout>;
  if (student && courses.state === "error")
    return (
      <Layout>
        <div className="card narrow stack">
          <div className="error" role="alert">{t("error")}</div>
          <button className="btn primary" onClick={courses.check}>{t("retry")}</button>
        </div>
      </Layout>
    );
  if (student && courses.state === "no") return <Layout><MyCourses onSaved={courses.check} /></Layout>;
  return (
    <Layout>
      <Nav />
      <Routes>
        <Route path="/" element={student ? <StudentHome /> : <AdvisorInbox />} />
        <Route path="/thread/:id" element={<ThreadPage />} />
        {student && <Route path="/my-courses" element={<MyCourses />} />}
        <Route path="/office-hours" element={student ? <StudentOfficeHours /> : <AdvisorOfficeHours />} />
        {!student && <Route path="/group" element={<AdvisorGroup />} />}
        {!student && <Route path="/group/:sid" element={<AdvisorStudent />} />}
        {!student && <Route path="/duties" element={<AdvisorDuties />} />}
        {profile.role === "admin" && <Route path="/admin" element={<AdminHome />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routed />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
