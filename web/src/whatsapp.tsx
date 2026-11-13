import { FormEvent, useEffect, useState } from "react";
import Icon from "./components/Icon";
import Layout from "./components/Layout";
import { useI18n } from "./i18n";
import { supabase } from "./supabase";

// Staff WhatsApp numbers (0022, owner 2026-11-13): each staff member enters their own; every student can message them.
// Numbers are stored as 201XXXXXXXXX, so a link is simply wa.me/<number>.

export const waLink = (n: string) => `https://wa.me/${n}`;
/** 20 + 10 digits -> the local 11-digit form starting with 0, grouped 4-3-4 (how people write it in Egypt) */
export const waLocal = (n: string) => { const l = "0" + n.slice(2); return `${l.slice(0, 4)} ${l.slice(4, 7)} ${l.slice(7)}`; };

/** Numbers for these staff names (one request). Names without a number are left out. */
export function useStaffWhatsapp(names: string[]) {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  const key = [...new Set(names)].sort().join("|");
  useEffect(() => {
    if (!key) return;
    supabase.from("staff_contacts").select("staff_name, whatsapp").in("staff_name", key.split("|"))
      .then(({ data, error }) => { if (!error) setMap(new Map(((data as { staff_name: string; whatsapp: string }[]) ?? []).map((r) => [r.staff_name, r.whatsapp]))); });
  }, [key]);
  return map;
}

/** Small "WhatsApp" link next to a staff name; nothing when the number is not known. */
export function WaLink({ name, map }: { name: string; map: Map<string, string> }) {
  const { t } = useI18n();
  const n = map.get(name);
  if (!n) return null;
  return (
    <a className="wa-link" href={waLink(n)} target="_blank" rel="noopener noreferrer" aria-label={`${t("whatsappTo")} ${name}`}>
      <Icon name="whatsapp" size={16} />{t("whatsapp")}
    </a>
  );
}

/** Form to enter / change my number. Used as the required step after sign-in and from "More". */
export function WhatsappForm({ current, onSaved, onCancel }: { current?: string | null; onSaved: (n: string) => void; onCancel?: () => void }) {
  const { t } = useI18n();
  const [val, setVal] = useState(current ? "0" + current.slice(2) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("set_my_whatsapp", { p_number: val });
    setBusy(false);
    if (error) return setErr(error.code === "22023" ? t("whatsappInvalid") : t("error"));
    onSaved(data as string);
  }
  return (
    <form onSubmit={save} className="stack">
      <label>{t("whatsappNumber")}
        <input type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required maxLength={20} placeholder="01X XXXX XXXX"
          value={val} onChange={(e) => setVal(e.target.value)} />
      </label>
      <p className="hint">{t("whatsappHint")}</p>
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn primary lg block" disabled={busy || !val.trim()}><Icon name="check" />{t("save")}</button>
      {onCancel && <button type="button" className="btn ghost block" onClick={onCancel}>{t("cancel")}</button>}
    </form>
  );
}

/** Staff must have a number before using the site (owner: required). Students and the loading state pass through. */
export function RequireWhatsapp({ staffName, children }: { staffName: string | null | undefined; children: React.ReactNode }) {
  const { t } = useI18n();
  const [state, setState] = useState<"loading" | "missing" | "ok">(staffName ? "loading" : "ok");
  useEffect(() => {
    if (!staffName) return setState("ok");
    supabase.from("staff_contacts").select("whatsapp").eq("staff_name", staffName).maybeSingle()
      .then(({ data, error }) => setState(error || data ? "ok" : "missing"));   // on a read error do not lock people out
  }, [staffName]);
  if (state === "loading") return <Layout><div className="skeleton" style={{ height: 180 }} /></Layout>;
  if (state === "missing")
    return (
      <Layout><div className="card narrow stack">
        <span className="wa-hero"><Icon name="whatsapp" size={28} /></span>
        <h1>{t("whatsappTitle")}</h1>
        <p className="muted">{t("whatsappWhy")}</p>
        <WhatsappForm onSaved={() => setState("ok")} />
      </div></Layout>
    );
  return <>{children}</>;
}
