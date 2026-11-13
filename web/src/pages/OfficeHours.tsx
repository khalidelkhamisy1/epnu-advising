import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../auth";
import { cairoToISO, fmtDate, fmtTime, useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Slot { id: number; staff_name: string; starts_at: string; ends_at: string; location: string | null; capacity: number }
interface Booking { id: number; slot_id: number; student_id: string; note: string | null; students?: { name: string | null } | null }

async function availability(): Promise<Record<number, number>> {
  const { data } = await supabase.rpc("slot_availability");
  return Object.fromEntries(((data as { slot_id: number; booked: number }[]) ?? []).map((r) => [r.slot_id, Number(r.booked)]));
}

const timeRange = (s: Slot, lang: "ar" | "en") =>
  `${fmtDate(s.starts_at, lang)} – ${fmtTime(s.ends_at, lang)}`;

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
  const [capacity, setCapacity] = useState(3);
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
      location: location.trim() || null, capacity,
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
          <label>{t("capacity")}<input type="number" min={1} max={50} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} /></label>
          {err && <div className="error" role="alert">{err}</div>}
          <p className="hint">{t("cairoTime")}</p>
          <button className="btn primary">{t("addSlot")}</button>
        </form>
      </section>
      <section className="card">
        <h3>{t("mySlots")}</h3>
        {slots.length === 0 ? <p className="muted">{t("noSlots")}</p> : slots.map((s) => {
          const mine = bookings.filter((b) => b.slot_id === s.id);
          return (
            <article key={s.id} className="ann">
              <div className="row between">
                <strong>{timeRange(s, lang)}</strong>
                <button className="btn ghost small" onClick={() => remove(s.id)}>{t("delete")}</button>
              </div>
              <span className="muted" dir="auto">{s.location ?? ""} · {t("booked")} {mine.length}/{s.capacity}</span>
              <ul className="plain">{mine.map((b) => (
                <li key={b.id}><span dir="ltr">{b.student_id}</span> {b.students?.name}{b.note && <span className="muted" dir="auto"> — {b.note}</span>}</li>
              ))}</ul>
            </article>
          );
        })}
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

  return (
    <div className="card wide">
      <h2>{t("advisorSlots")}</h2>
      {err && <div className="error" role="alert">{err}</div>}
      {slots.length === 0 ? <p className="muted">{t("noSlots")}</p> : slots.map((s) => {
        const my = mine.find((b) => b.slot_id === s.id);
        const left = s.capacity - (booked[s.id] ?? 0);
        return (
          <article key={s.id} className="ann">
            <div className="row between">
              <div>
                <strong>{s.staff_name}</strong> · {timeRange(s, lang)}
                <div className="muted" dir="auto">{s.location ?? ""} {!my && <>· {left > 0 ? `${left} ${t("places")}` : t("full")}</>}</div>
              </div>
              {my ? (
                <div className="row"><span className="badge answered">{t("myBooking")}</span>
                  <button className="btn ghost small" onClick={() => cancel(my.id)}>{t("cancelBooking")}</button></div>
              ) : (
                <div className="row">
                  <input className="search" placeholder={t("noteOptional")} aria-label={t("noteOptional")} maxLength={500}
                    value={note[s.id] ?? ""} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
                  <button className="btn primary small" disabled={left <= 0} onClick={() => book(s)}>{t("book")}</button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
