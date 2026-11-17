import { useState } from "react";
import { useI18n } from "../i18n";
import AdminCourses from "./AdminCourses";
import CoursesReminder from "./CoursesReminder";
import AdminDuties from "./AdminDuties";
import AdminGroups from "./AdminGroups";
import AdminStats from "./AdminStats";
import AdminStudents from "./AdminStudents";
import AdvisorInbox from "../pages/AdvisorInbox";
import DeanHome from "../dean/DeanHome";

export default function AdminHome() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"dean" | "stats" | "students" | "groups" | "duties" | "courses" | "threads">("stats");
  return (
    <div className="stack">
      <div className="row">
        <button className={`btn small ${tab === "dean" ? "primary" : "ghost"}`} onClick={() => setTab("dean")}>{t("adminDean")}</button>
        <button className={`btn small ${tab === "stats" ? "primary" : "ghost"}`} onClick={() => setTab("stats")}>{t("adminStats")}</button>
        <button className={`btn small ${tab === "students" ? "primary" : "ghost"}`} onClick={() => setTab("students")}>{t("adminStudents")}</button>
        <button className={`btn small ${tab === "groups" ? "primary" : "ghost"}`} onClick={() => setTab("groups")}>{t("adminGroups")}</button>
        <button className={`btn small ${tab === "duties" ? "primary" : "ghost"}`} onClick={() => setTab("duties")}>{t("adminDuties")}</button>
        <button className={`btn small ${tab === "courses" ? "primary" : "ghost"}`} onClick={() => setTab("courses")}>{t("adminCourses")}</button>
        <button className={`btn small ${tab === "threads" ? "primary" : "ghost"}`} onClick={() => setTab("threads")}>{t("adminThreads")}</button>
      </div>
      {tab === "dean" && <DeanHome />}
      {tab === "stats" && <AdminStats />}
      {tab === "students" && <AdminStudents />}
      {tab === "groups" && <AdminGroups />}
      {tab === "duties" && <AdminDuties />}
      {tab === "courses" && <><CoursesReminder /><AdminCourses /></>}
      {tab === "threads" && <AdvisorInbox scope="all" />}
    </div>
  );
}
