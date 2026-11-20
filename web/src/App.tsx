import { lazy, ReactNode, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import { InstallPrompt } from "./components/AppActions";
import { AuthProvider, useAuth } from "./auth";
import { I18nProvider, useI18n } from "./i18n";
import Nav from "./components/Nav";
import RequireNotifications from "./components/RequireNotifications";
import RequireCourses from "./components/RequireCourses";
import WhatsNew from "./components/WhatsNew";
import AdvisorInbox from "./pages/AdvisorInbox";
import FirstLogin from "./pages/FirstLogin";
import Login from "./pages/Login";
import StudentHome from "./pages/StudentHome";

// Code splitting (optimisation, 2026-11-14): each role's home page ships in the first file; every other page is its
// own chunk loaded on first visit, so a student never downloads the admin or advisor pages.
const pages = {
  thread: () => import("./pages/ThreadPage"),
  newRequest: () => import("./pages/NewRequest"),
  requests: () => import("./pages/StudentRequests"),
  more: () => import("./pages/More"),
  officeHours: () => import("./pages/OfficeHours"),
  myCourses: () => import("./pages/MyCourses"),
  group: () => import("./pages/AdvisorGroup"),
  student: () => import("./pages/AdvisorStudent"),
  duties: () => import("./pages/AdvisorDuties"),
  admin: () => import("./admin/AdminHome"),
  dean: () => import("./dean/DeanHome"),
  deanStaff: () => import("./dean/DeanStaff"),
  deanThread: () => import("./dean/DeanThread"),
  deanReport: () => import("./dean/DeanReport"),
};
const ThreadPage = lazy(pages.thread);
const NewRequest = lazy(pages.newRequest);
const StudentRequests = lazy(pages.requests);
const More = lazy(pages.more);
const StudentOfficeHours = lazy(() => pages.officeHours().then((m) => ({ default: m.StudentOfficeHours })));
const AdvisorOfficeHours = lazy(() => pages.officeHours().then((m) => ({ default: m.AdvisorOfficeHours })));
const MyCourses = lazy(pages.myCourses);
const AdvisorGroup = lazy(pages.group);
const AdvisorStudent = lazy(pages.student);
const AdvisorDuties = lazy(pages.duties);
const AdminHome = lazy(pages.admin);
const DeanHome = lazy(pages.dean);
const DeanStaff = lazy(pages.deanStaff);
const DeanThread = lazy(pages.deanThread);
const DeanReport = lazy(pages.deanReport);

/** After the first screen is up, fetch the pages this role opens most, while the browser is idle. */
function usePrefetch(student: boolean) {
  useEffect(() => {
    const go = () => (student ? [pages.thread, pages.newRequest, pages.requests, pages.more]
      : [pages.thread, pages.group, pages.student, pages.more]).forEach((f) => f().catch(() => {}));
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(go) : window.setTimeout(go, 1500);
    return () => { if (!w.requestIdleCallback) clearTimeout(id); };
  }, [student]);
}
import { RequireWhatsapp } from "./whatsapp";
import { hideSplash } from "./splash";

/** Admin tables get the wide layout; every other screen is the mobile-first column. */
function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { pathname } = useLocation();
  return <Layout full={wide || pathname.startsWith("/admin") || pathname.startsWith("/dean")}>{children}</Layout>;
}

/** Step 18: the dean reads only (dashboard, staff pages, conversations, report). No notifications, no WhatsApp. */
function DeanMain() {
  return (
    <Shell wide>
      <Nav />
      <Suspense fallback={<div className="skeleton" style={{ height: 180 }} aria-busy="true" />}>
      <Routes>
        <Route path="/" element={<DeanHome />} />
        <Route path="/dean/staff/:name" element={<DeanStaff />} />
        <Route path="/dean/thread/:id" element={<DeanThread />} />
        <Route path="/dean/report" element={<DeanReport />} />
        <Route path="/more" element={<More />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Shell>
  );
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
  if (profile.role === "dean") return <DeanMain />;
  // staff enter their WhatsApp number once before anything else (owner, 2026-11-13)
  // notifications are required for everyone (owner, 2026-11-13); staff also give their WhatsApp number once
  if (profile.staff_name && profile.role !== "student")
    return <RequireNotifications><RequireWhatsapp staffName={profile.staff_name}><Main /></RequireWhatsapp></RequireNotifications>;
  // students also pick their registered courses once before anything else (owner, 2026-11-16)
  if (profile.role === "student") return <RequireNotifications><RequireCourses><Main /></RequireCourses></RequireNotifications>;
  return <RequireNotifications><Main /></RequireNotifications>;
}

function Main() {
  const { profile } = useAuth();
  const student = profile?.role === "student";
  usePrefetch(student);                       // hooks before the early return
  if (!profile) return null;
  // registered courses are asked inside the new-request flow when an absence / regrade needs them (owner, 2026-11-13)
  return (
    <Shell>
      <Nav />
      <WhatsNew student={student} />
      <Suspense fallback={<div className="skeleton" style={{ height: 180 }} aria-busy="true" />}>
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
        {profile.role === "admin" && <Route path="/dean/staff/:name" element={<DeanStaff />} />}
        {profile.role === "admin" && <Route path="/dean/thread/:id" element={<DeanThread />} />}
        {profile.role === "admin" && <Route path="/dean/report" element={<DeanReport />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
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
