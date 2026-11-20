import { ReactNode, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import Icon from "./Icon";

/** What the student is about to send: the chosen lines (each a list of parts, shown "a · b · c") and their own words.
 *  Parts are separate so English course names and numbers keep their order inside Arabic text. */
export interface SendSummary { lines: string[][]; body: string }
const LATIN = /^[\x20-\x7E]+$/;

/** Students sometimes pick one course and write about another (owner, 2026-11-20): every request form shows what it
 *  will send and waits for "Yes, send" before calling the server. `ask` resolves true to send, false to go back. */
export function useConfirmSend(): [(s: SendSummary) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<{ s: SendSummary; done: (ok: boolean) => void } | null>(null);
  const ask = (s: SendSummary) => new Promise<boolean>((done) => setPending({ s, done }));
  const close = (ok: boolean) => { pending?.done(ok); setPending(null); };
  return [ask, pending && <ConfirmSheet s={pending.s} onClose={close} />];
}

const Part = ({ p }: { p: string }) => <bdi dir={LATIN.test(p) ? "ltr" : "auto"}>{p}</bdi>;

/** Each line: the course alone on the first row, then what about it (type, weeks, date) on the next (owner, 2026-11-20). */
function ConfirmSheet({ s, onClose }: { s: SendSummary; onClose: (ok: boolean) => void }) {
  const { t } = useI18n();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();                       // the safe button has focus: Enter never sends by mistake
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);
  return (
    <div className="sheet-backdrop" onClick={() => onClose(false)}>
      <div className="install-sheet confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}>
        <span className="gate-hero"><Icon name="alert" size={28} /></span>
        <h2 id="confirm-title">{t("confirmSendTitle")}</h2>
        <p className="muted">{t("confirmSendHint")}</p>
        {s.lines.length > 0 && (
          <div className="confirm-block">
            <strong>{t("confirmSendCourses")}</strong>
            <ul>{s.lines.map(([head, ...rest], i) => (
              <li key={i}>
                <span className="confirm-course"><Part p={head} /></span>
                {rest.length > 0 && <span className="confirm-meta">{rest.map((p, j) => (
                  <span key={j}>{j > 0 && (rest[j - 1].endsWith(":") ? " " : " · ")}<Part p={p} /></span>))}</span>}
              </li>))}</ul>
          </div>
        )}
        <div className="confirm-block">
          <strong>{t("confirmSendBody")}</strong>
          <p dir="auto" className="confirm-body">{s.body}</p>
        </div>
        <div className="install-actions">
          <button className="btn primary lg block" onClick={() => onClose(true)}><Icon name="send" />{t("confirmSendYes")}</button>
          <button ref={back} className="btn ghost block" onClick={() => onClose(false)}>{t("confirmSendBack")}</button>
        </div>
      </div>
    </div>
  );
}
