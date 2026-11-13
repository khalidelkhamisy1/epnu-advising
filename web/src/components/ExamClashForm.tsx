import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";
import { EXAM_TYPES, ExamType } from "./ExamExcuseForm";
import Icon from "./Icon";

// Exam clash (0024, owner 2026-11-13): several clash cards in one request. Each card = two of the student's
// registered courses whose exams fall at the same time, with the exam type and the date (like the exam excuse).
interface Card { a: string; b: string; type: ExamType; date: string }
const MAX_CARDS = 10;
const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const shift = (days: number) => iso(new Date(Date.now() + days * 864e5));
const blank = (): Card => ({ a: "", b: "", type: "midterm", date: "" });

export default function ExamClashForm({ onSent }: { onSent: (id?: number) => void }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [cards, setCards] = useState<Card[]>([blank()]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const min = shift(-180), max = shift(180);

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      setCourses((data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort());
    });
  }, []);

  const set = (i: number, patch: Partial<Card>) => setCards((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  /** tap a course: fill the card's first empty slot, or empty the slot it already sits in */
  const pick = (i: number, name: string) => {
    const c = cards[i];
    if (c.a === name) return set(i, { a: "" });
    if (c.b === name) return set(i, { b: "" });
    if (!c.a) return set(i, { a: name });
    if (!c.b) return set(i, { b: name });
  };

  async function send(e: FormEvent) {
    e.preventDefault();
    if (cards.some((c) => !c.a || !c.b)) return setErr(t("clashPickBoth"));
    if (cards.some((c) => !c.date)) return setErr(t("examDatePick"));
    if (cards.some((c) => c.date < min || c.date > max)) return setErr(t("examDateRange"));
    const key = (c: Card) => [[c.a, c.b].sort().join("|"), c.type, c.date].join("|");
    if (new Set(cards.map(key)).size !== cards.length) return setErr(t("clashRepeated"));
    if (!body.trim()) return;
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_exam_clash", {
      p_cards: cards.map((c) => ({ a: c.a, b: c.b, exam_type: c.type, exam_date: c.date })), p_body: body.trim(),
    });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    onSent(typeof data === "number" ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (courses.length < 2) return <p className="notice">{t("clashTwo")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  return (
    <form onSubmit={send} className="stack">
      {cards.map((c, i) => (
        <fieldset key={i} className="clash-card">
          <div className="req-row-head">
            <b>{t("clashN")} {i + 1}</b>
            {cards.length > 1 && (
              <button type="button" className="btn ghost small" onClick={() => setCards((cs) => cs.filter((_, j) => j !== i))}>
                <Icon name="x" size={16} />{t("removeRow")}
              </button>
            )}
          </div>
          <div className="clash-slots">
            {(["a", "b"] as const).map((side, s) => (
              <div key={side} style={{ display: "contents" }}>
                {s === 1 && <div className="clash-link" aria-hidden="true"><span className="clash-link-ico"><Icon name="clash" size={16} /></span>{t("clashSameTime")}</div>}
                <button type="button" className={`clash-slot${c[side] ? " filled" : ""}`} onClick={() => c[side] && set(i, { [side]: "" })}
                  aria-label={c[side] ? `${t("removeRow")} ${c[side]}` : t(s === 0 ? "clashCourseA" : "clashCourseB")}>
                  <span className="clash-slot-n">{s + 1}</span>
                  <span className="clash-slot-text">
                    <span className="clash-slot-label">{t(s === 0 ? "clashCourseA" : "clashCourseB")}</span>
                    {c[side] ? <bdi className="clash-slot-name">{c[side]}</bdi> : <span className="clash-slot-empty">{t("clashTapBelow")}</span>}
                  </span>
                  {c[side] && <Icon name="x" size={16} />}
                </button>
              </div>
            ))}
          </div>
          <span className="field-label" id={`clash-courses-${i}`}>{t("clashYourCourses")}</span>
          <div className="chip-pick" role="group" aria-labelledby={`clash-courses-${i}`}>
            {courses.map((name) => {
              const at = c.a === name ? 1 : c.b === name ? 2 : 0;
              return (
                <button type="button" key={name} aria-pressed={at > 0} disabled={!at && !!c.a && !!c.b} dir="ltr" onClick={() => pick(i, name)}>
                  {at > 0 && <span className="chip-n">{at}</span>}{name}
                </button>
              );
            })}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-label" id={`ctype-${i}`}>{t("examType")}</span>
            <div className="segmented" role="group" aria-labelledby={`ctype-${i}`}>
              {EXAM_TYPES.map((x) => (
                <button type="button" key={x.k} aria-pressed={c.type === x.k} onClick={() => set(i, { type: x.k })}>{t(x.label)}</button>
              ))}
            </div>
          </div>
          <label>{t("examDate")}
            <input type="date" dir="ltr" required min={min} max={max} value={c.date} onChange={(e) => set(i, { date: e.target.value })} />
          </label>
        </fieldset>
      ))}
      {cards.length < MAX_CARDS && (
        <button type="button" className="btn block" onClick={() => setCards((cs) => [...cs, { ...blank(), type: cs[cs.length - 1].type }])}>
          <Icon name="plus" />{t("addClash")}
        </button>
      )}
      <label>{t("clashComment")}
        <textarea value={body} maxLength={5000} rows={3} onChange={(e) => setBody(e.target.value)} required dir="auto" />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
    </form>
  );
}
