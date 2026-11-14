import { ReactNode, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import { InstallPrompt } from "./components/AppActions";
import { AuthProvider, useAuth } from "./auth";
import { I18nProvider, useI18n } from "./i18n";
import AdminHome from "./admin/AdminHome";
import Nav from "./components/Nav";
import RequireNotifications from "./components/RequireNotifications";
import AdvisorDuties from "./pages/AdvisorDuties";
import AdvisorGroup from "./pages/AdvisorGroup";
import AdvisorInbox from "./pages/AdvisorInbox";
import AdvisorStudent from "./pages/AdvisorStudent";
import { AdvisorOfficeHours, StudentOfficeHours } from "./pages/OfficeHours";
import FirstLogin from "./pages/FirstLogin";
import Login from "./pages/Login";
import More from "./pages/More";
import MyCourses from "./pages/MyCourses";
import NewRequest from "./pages/NewRequest";
import StudentHome from "./pages/StudentHome";
import StudentRequests from "./pages/StudentRequests";
import ThreadPage from "./pages/ThreadPage";
import { RequireWhatsapp } from "./whatsapp";
import { hideSplash } from "./splash";

/** Admin tables get the wide layout; every other screen is the mobile-first column. */
function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Layout full={pathname.startsWith("/admin")}>{children}</Layout>;
}

function Routed() {
  const { session, profile, profileState, loading, reloadProfile } = useAuth();
  const { t } = useI18n();
  // the loading screen leaves once we know who is signed in (and their profile, if any)
  const ready = !loading && !(session && profileState === "loading" && !profile);
  useEffect(() => { if (ready) hideSplash(); }, [ready]);
  if (loading) return <div className="center pad">{t("loading")}</div>;
  if (!session) return <Login />;
  if (profileState === "loading" && !profile) return <Layout><div className="skeleton" style={{ height: 180 }} /></Layout>;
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
  // staff enter their WhatsApp number once before anything else (owner, 2026-11-13)
  // notifications are required for everyone (owner, 2026-11-13); staff also give their WhatsApp number once
  if (profile.staff_name && profile.role !== "student")
    return <RequireNotifications><RequireWhatsapp staffName={profile.staff_name}><Main /></RequireWhatsapp></RequireNotifications>;
  return <RequireNotifications><Main /></RequireNotifications>;
}

function Main() {
  const { profile } = useAuth();
  if (!profile) return null;
  const student = profile.role === "student";
  // registered courses are asked inside the new-request flow when an absence / regrade needs them (owner, 2026-11-13)
  return (
    <Shell>
      <Nav />
      <Routes>
        <Route path="/" element={student ? <StudentHome /> : <AdvisorInbox />} />
        <Route path="/thread/:id" element={<ThreadPage />} />
        <Route path="/office-hours" element={student ? <StudentOfficeHours /> : <AdvisorOfficeHours />} />
        <Route path="/more" element={<More />} />
        {student && <Route path="/requests" element={<StudentRequests />} />}
        {student && <Route path="/new" element={<NewRequest />} />}
        {student && <Route path="/new/:kind" element={<NewRequest />} />}
        {student && <Route path="/my-courses" element={<MyCourses />} />}
        {!student && <Route path="/group" element={<AdvisorGroup />} />}
        {!student && <Route path="/group/:sid" element={<AdvisorStudent />} />}
        {!student && <Route path="/duties" element={<AdvisorDuties />} />}
        {profile.role === "admin" && <Route path="/admin" element={<AdminHome />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routed />
          <InstallPrompt />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
