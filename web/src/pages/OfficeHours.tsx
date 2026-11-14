import { FormEvent, useEffect, useState } from "react";
import Icon from "../components/Icon";
import { useAuth } from "../auth";
import { cairoToISO, fmtTime, TZ, useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Slot { id: number; staff_name: string; starts_at: string; ends_at: string; location: string | null; capacity: number | null }   // null = no limit (0025)
interface Booking { id: number; slot_id: number; student_id: string; note: string | null; students?: { name: string | null } | null }

async function availability(): Promise<Record<number, number>> {
  const { data } = await supabase.rpc("slot_availability");
  return Object.fromEntries(((data as { slot_id: number; booked: number }[]) ?? []).map((r) => [r.slot_id, Number(r.booked)]));
}

/** Calendar-leaf date block + who / when / where: the same head for the student and the advisor view. */
function SlotHead({ s, lang, who = true }: { s: Slot; lang: "ar" | "en"; who?: boolean }) {
  const loc = lang === "ar" ? "ar-EG" : "en-GB";
  const part = (o: Intl.DateTimeFormatOptions) => new Date(s.starts_at).toLocaleDateString(loc, { ...o, timeZone: TZ });
  return (
    <div className="slot-head">
      <div className="slot-date" aria-hidden="true">
        <span>{part({ weekday: "short" })}</span><b>{part({ day: "numeric" })}</b><span>{part({ month: "short" })}</span>
      </div>
      <div className="slot-info">
        {who && <b className="slot-who">{s.staff_name}</b>}
        <span className="sr-only">{part({ weekday: "long", day: "numeric", month: "long" })}</span>
        <span className="slot-line"><Icon name="clock" size={16} /><time>{fmtTime(s.starts_at, lang)} – {fmtTime(s.ends_at, lang)}</time></span>
        {s.location && <span className="slot-line"><Icon name="pin" size={16} /><span dir="auto">{s.location}</span></span>}
      </div>
    </div>
  );
}

/** Advisor: create and remove own slots, see who booked. */
export function AdvisorOfficeHours() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [date, setDate] = useState("");
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("11:00");
  const [location, setLocation] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const now = new Date().toISOString();
    const s = await supabase.from("office_hours").select("*").eq("staff_name", profile?.staff_name ?? "").gte("ends_at", now).order("starts_at");
    const ids = ((s.data as Slot[]) ?? []).map((x) => x.id);
    const b = await supabase.from("bookings").select("id, slot_id, student_id, note, students(name)").in("slot_id", ids);
    if (s.error || b.error) return setErr(t("error"));
    setSlots((s.data as Slot[]) ?? []);
    setBookings((b.data as unknown as Booking[]) ?? []);
  }
  useEffect(() => { load(); }, [profile?.staff_name]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const start = new Date(cairoToISO(date, from));
    const end = new Date(cairoToISO(date, to));
    if (!(end > start) || start < new Date()) return setErr(t("slotTimeError"));
    const { error } = await supabase.from("office_hours").insert({
      staff_name: profile?.staff_name, starts_at: start.toISOString(), ends_at: end.toISOString(),
      location: location.trim() || null,        // no student limit (owner, 2026-11-14)
    });
    if (error) return setErr(t("error"));
    load();
  }

  async function remove(id: number) {
    const n = bookings.filter((b) => b.slot_id === id).length;
    if (!window.confirm(n ? `${t("confirmDeleteSlot")} (${n})` : t("confirmDelete"))) return;
    const { error } = await supabase.from("office_hours").delete().eq("id", id);
    if (error) setErr(t("error"));
    load();
  }

  return (
    <div className="grid">
      <section className="card">
        <h3>{t("addSlot")}</h3>
        <form onSubmit={add} className="stack">
          <label>{t("date")}<input type="date" value={date} required onChange={(e) => setDate(e.target.value)} /></label>
          <div className="row">
            <label>{t("from")}<input type="time" value={from} required onChange={(e) => setFrom(e.target.value)} /></label>
            <label>{t("to")}<input type="time" value={to} required onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <label>{t("location")}<input value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} /></label>
          {err && <div className="error" role="alert">{err}</div>}
          <p className="hint">{t("cairoTime")}</p>
          <button className="btn primary">{t("addSlot")}</button>
        </form>
      </section>
      <section className="card">
        <h3>{t("mySlots")}</h3>
        {slots.length === 0 ? <p className="muted">{t("noSlots")}</p> : <div className="slots">{slots.map((s) => {
          const mine = bookings.filter((b) => b.slot_id === s.id);
          return (
            <article key={s.id} className="slot">
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <SlotHead s={s} lang={lang} who={false} />
                <span className={`badge ${s.capacity !== null && mine.length >= s.capacity ? "closed" : "answered"}`}><Icon name="users" size={14} />
                  {s.capacity === null ? `${mine.length} ${t("bookedLabel")}` : `${mine.length}/${s.capacity}`}</span>
              </div>
              {mine.length > 0 && <ul className="slot-people">{mine.map((b) => (
                <li key={b.id}><b>{b.students?.name ?? b.student_id}</b> <span className="muted" dir="ltr">{b.student_id}</span>
                  {b.note && <div className="muted" dir="auto">{b.note}</div>}</li>
              ))}</ul>}
              <button className="btn ghost small danger" onClick={() => remove(s.id)}><Icon name="x" size={16} />{t("delete")}</button>
            </article>
          );
        })}</div>}
      </section>
    </div>
  );
}

/** Student: book one of own advisors' future slots, cancel own booking. */
export function StudentOfficeHours() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [booked, setBooked] = useState<Record<number, number>>({});
  const [mine, setMine] = useState<Booking[]>([]);
  const [note, setNote] = useState<Record<number, string>>({});
  const [err, setErr] = useState("");

  async function load() {
    const [s, b, a] = await Promise.all([
      supabase.from("office_hours").select("*").gte("starts_at", new Date().toISOString()).order("starts_at"),
      supabase.from("bookings").select("id, slot_id, student_id, note"),
      availability(),
    ]);
    if (s.error || b.error) return setErr(t("error"));
    setSlots((s.data as Slot[]) ?? []);
    setMine((b.data as Booking[]) ?? []);
    setBooked(a);
  }
  useEffect(() => { load(); }, []);

  async function book(slot: Slot) {
    setErr("");
    const { error } = await supabase.from("bookings").insert({
      slot_id: slot.id, student_id: profile?.student_id, note: note[slot.id]?.trim() || null,
    });
    if (error) setErr(error.message.includes("full") ? t("full") : t("error"));
    load();
  }

  async function cancel(id: number) {
    const { error } = await supabase.from("bookings").delete().eq("id", id);
    if (error) setErr(t("error"));
    load();
  }

  // only what can still be booked (owner, 2026-11-14): open slots, slots with places left, and my own booking
  const shown = slots.filter((s) => mine.some((b) => b.slot_id === s.id) || s.capacity === null || s.capacity - (booked[s.id] ?? 0) > 0);
  return (
    <div className="page">
      <div className="page-head"><h1>{t("advisorSlots")}</h1></div>
      {err && <div className="error" role="alert">{err}</div>}
      {shown.length === 0 ? (
        <div className="card empty"><span className="ico"><Icon name="calendar" size={26} /></span><b>{t("noSlots")}</b></div>
      ) : <div className="slots">{shown.map((s) => {
        const my = mine.find((b) => b.slot_id === s.id);
        const left = s.capacity === null ? Infinity : s.capacity - (booked[s.id] ?? 0);
        return (
          <article key={s.id} className={`slot card${my ? " mine" : ""}`}>
            <div className="row between" style={{ alignItems: "flex-start" }}>
              <SlotHead s={s} lang={lang} />
              {my ? <span className="badge answered"><Icon name="check" size={14} />{t("myBooking")}</span>
                : <span className="badge needs"><Icon name="check" size={14} />{left === Infinity ? t("slotOpen") : left === 1 ? t("placeOne") : `${left} ${t("places")}`}</span>}
            </div>
            {my ? (
              <button className="btn block danger" onClick={() => cancel(my.id)}><Icon name="x" size={18} />{t("cancelBooking")}</button>
            ) : left > 0 && (
              <div className="slot-book">
                <input placeholder={t("noteOptional")} aria-label={t("noteOptional")} maxLength={500} dir="auto"
                  value={note[s.id] ?? ""} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
                <button className="btn primary" onClick={() => book(s)}><Icon name="calendar" size={18} />{t("book")}</button>
              </div>
            )}
          </article>
        );
      })}</div>}
    </div>
  );
}
