import { useCallback, useEffect, useRef, useState } from "react";
import { playPing } from "../sound";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { OVERDUE_HOURS } from "../kinds";
import { myGroupCodes, overdueColumn, supabase } from "../supabase";
import { myThreads } from "../threads";
import { usePoll } from "../usePoll";
import DevCredit from "./DevCredit";
import Icon, { IconName } from "./Icon";

interface Item { to: string; label: Key; icon: IconName; count?: number }

/** Bottom tab bar on small screens, side navigation from 960px. Four places per role; everything else lives in "More". */
export default function Nav() {
  const { t } = useI18n();
  const { profile, session } = useAuth();
  const [count, setCount] = useState(0);
  const prev = useRef<number | null>(null);
  // a new reply / new request while the app is open: ping (not on the first load)
  useEffect(() => { if (prev.current !== null && count > prev.current) playPing(); prev.current = count; }, [count]);
  const student = profile?.role === "student";

  // badge: unread replies for a student, requests that need a reply for an advisor (own groups only)
  const refresh = useCallback(async () => {
    if (!profile || profile.role === "dean") return;      // the dean has no inbox (0037)
    if (student) {
      const list = await myThreads(session?.user.id, 100);
      if (list) setCount(list.filter((x) => x.unread).length);
      return;
    }
    const codes = await myGroupCodes(profile.staff_name);
    const open = new Set<number>();
    if (codes.length) {
      // 0030: coordinator-led requests count for the advisor only after 48 h without a reply
      const late = new Date(Date.now() - OVERDUE_HOURS * 3600e3).toISOString(), col = await overdueColumn();
      const { data } = await supabase.from("threads").select("id, students!inner(group_code)").eq("status", "open")
        .in("students.group_code", codes).or(`routed.eq.false,${col}.lt.${late}`).limit(500);
      ((data as { id: number }[]) ?? []).forEach((r) => open.add(r.id));
    }
    if (profile.staff_name) {             // requests that reach me as attendance / course coordinator (0018)
      const { data } = await supabase.from("threads").select("id, thread_staff!inner(staff_name)").eq("status", "open")
        .eq("thread_staff.staff_name", profile.staff_name).limit(500);
      ((data as { id: number }[]) ?? []).forEach((r) => open.add(r.id));
    }
    setCount(open.size);
  }, [profile?.user_id, student]);
  useEffect(() => { refresh(); }, [refresh]);
  usePoll(refresh, 15000);
  if (!profile) return null;

  const items: Item[] = profile.role === "dean"
    ? [{ to: "/", label: "navDean", icon: "chart" }, { to: "/dean/report", label: "deanReport", icon: "download" },
       { to: "/more", label: "navMore", icon: "menu" }]
    : student
    ? [{ to: "/", label: "navHome", icon: "home" }, { to: "/requests", label: "navRequests", icon: "inbox", count },
       { to: "/office-hours", label: "navOfficeHours", icon: "calendar" }, { to: "/more", label: "navMore", icon: "menu" }]
    : [{ to: "/", label: "navInbox", icon: "inbox", count }, { to: "/group", label: "navGroup", icon: "users" },
       { to: "/office-hours", label: "navOfficeHours", icon: "calendar" }, { to: "/more", label: "navMore", icon: "menu" }];

  return (
    <nav className="tabbar" aria-label="Main">
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>
          <span className="ico"><Icon name={it.icon} /></span>
          <span>{t(it.label)}</span>
          {!!it.count && <span className="count" aria-label={`${it.count}`}>{it.count > 99 ? "99+" : it.count}</span>}
        </NavLink>
      ))}
      <DevCredit className="nav-credit" />
    </nav>
  );
}
