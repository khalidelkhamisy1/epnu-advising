import { FormEvent, useState } from "react";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";
import { useConfirmSend } from "./ConfirmSend";
import type { Draft } from "../draft";

// Psychological support (0025, owner 2026-11-14): a calm, private first step. Reaches the group's advisors only.
// The optional topic and the preferred way to talk go into the first message, so the advisor sees them at once.
const TOPICS: Key[] = ["supportTopicStudy", "supportTopicAnxiety", "supportTopicPersonal", "supportTopicOther"];
type Way = "chat" | "meet";

export default function SupportForm({ onSent, initial }: { onSent: (id?: number) => void; initial?: Draft }) {
  const { t } = useI18n();
  const [topic, setTopic] = useState<Key | null>(null);
  const [way, setWay] = useState<Way>("chat");
  const [body, setBody] = useState(initial?.body ?? "");   // editing (0049): the text without the topic / way lines
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmSend, confirmSheet] = useConfirmSend();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    const head = [
      topic && `${t("supportTopicLine")}: ${t(topic)}`,
      `${t("supportWayLine")}: ${t(way === "chat" ? "supportWayChat" : "supportWayMeet")}`,
    ].filter(Boolean).join("\n");
    if (!(await confirmSend({ lines: head.split("\n").map((l) => [l]), body: body.trim() }))) return;
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_support", { p_body: `${head}\n\n${body.trim()}` });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student wrote
    onSent(typeof data === "number" ? data : undefined);
  }

  return (
    <form onSubmit={submit} className="stack">
      <div className="callout calm" role="note"><Icon name="heart" size={20} /><p>{t("supportSafe")}</p></div>
      <div className="stack" style={{ gap: 6 }}>
        <span className="field-label" id="sup-topic">{t("supportTopic")}</span>
        <div className="chips wrap" role="group" aria-labelledby="sup-topic">
          {TOPICS.map((k) => (
            <button type="button" key={k} className="chip" aria-pressed={topic === k} onClick={() => setTopic(topic === k ? null : k)}>{t(k)}</button>
          ))}
        </div>
      </div>
      <label>{t("supportMessage")}
        <textarea value={body} maxLength={4800} rows={6} onChange={(e) => setBody(e.target.value)} required dir="auto" />
      </label>
      <div className="stack" style={{ gap: 6 }}>
        <span className="field-label" id="sup-way">{t("supportWay")}</span>
        <div className="segmented" role="group" aria-labelledby="sup-way">
          {(["chat", "meet"] as Way[]).map((w) => (
            <button type="button" key={w} aria-pressed={way === w} onClick={() => setWay(w)}>{t(w === "chat" ? "supportWayChat" : "supportWayMeet")}</button>
          ))}
        </div>
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
      {confirmSheet}
    </form>
  );
}
