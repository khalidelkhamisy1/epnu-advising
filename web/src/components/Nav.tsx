import { NavLink } from "react-router-dom";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";

export default function Nav() {
  const { t } = useI18n();
  const { profile } = useAuth();
  if (!profile) return null;
  const items: [string, Key][] =
    profile.role === "student"
      ? [["/", "navHome"], ["/my-courses", "navMyCourses"], ["/office-hours", "navOfficeHours"]]
      : [["/", "navInbox"], ["/group", "navGroup"], ["/duties", "navDuties"], ["/office-hours", "navOfficeHours"],
         ...(profile.role === "admin" ? ([["/admin", "navAdmin"]] as [string, Key][]) : [])];
  return (
    <nav className="tabs" aria-label="Main">
      {items.map(([to, key]) => (
        <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `tab${isActive ? " active" : ""}`}>
          {t(key)}
        </NavLink>
      ))}
    </nav>
  );
}
