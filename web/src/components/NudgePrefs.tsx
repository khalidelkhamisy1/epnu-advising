import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";

// Scheduled reminders for staff (0027, owner 2026-11-14). All on by default; each one can be switched off here.
const KINDS: { kind: string; label: Key; hint: Key; admin?: boolean }[] = [
  { kind: "morning", label: "nudgeMorning", hint: "nudgeMorningHint" },
  { kind: "late", label: "nudgeLate", hint: "nudgeLateHint" },
  { kind: "office", label: "nudgeOffice", hint: "nudgeOfficeHint" },
  { kind: "weekly", label: "nudgeWeekly", hint: "nudgeWeeklyHint" },
  { kind: "inbox_zero", label: "nudgeZero", hint: "nudgeZeroHint" },
  { kind: "admin_late", label: "nudgeAdminLate", hint: "nudgeAdminLateHint", admin: true },
];

export default function NudgePrefs() {
  const { t } = useI18n();
  const { profile } = useAuth();
  const [off, setOff] = useState<string[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    supabase.from("staff_nudge_prefs").select("off").maybeSingle()
      .then(({ data }) => setOff((data as { off: string[] } | null)?.off ?? []));
  }, []);

  async function flip(kind: string) {
    if (!off) return;
    const on = off.includes(kind);                 // currently off -> turn on
    const before = off;
    setOff(on ? off.filter((k) => k !== kind) : [...off, kind]);
    setErr(false);
    const { error } = await supabase.rpc("set_nudge_pref", { p_kind: kind, p_on: on });
    if (error) { setOff(before); setErr(true); }
  }

  return (
    <>
      <h2 className="group-title">{t("nudgeSection")}</h2>
      <section className="card flush">
        <ul className="menu-list">
          {KINDS.filter((k) => !k.admin || profile?.role === "admin").map((k) => {
            const isOn = !!off && !off.includes(k.kind);
            return (
              <li key={k.kind}>
                <button role="switch" aria-checked={isOn} disabled={!off} onClick={() => flip(k.kind)} className="switch-row">
                  <span className="grow"><span className="switch-label">{t(k.label)}</span><span className="hint">{t(k.hint)}</span></span>
                  <span className="switch" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint menu-foot">{t("nudgeRules")}</p>
      </section>
      {err && <div className="error" role="alert">{t("error")}</div>}
    </>
  );
}
