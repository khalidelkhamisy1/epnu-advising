import { useEffect, useState } from "react";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";

interface Tpl { id: number; body: string }
const BUILT_IN: Key[] = ["tplReceived", "tplBringProof", "tplComeOffice", "tplForwarded", "tplDone"];

/** Staff only (0019): pick a reply to put in the composer; save the current text as one of my replies. */
export default function SavedReplies({ draft, onPick }: { draft: string; onPick: (text: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<Tpl[]>([]);
  const [err, setErr] = useState(false);

  async function load() {
    const { data, error } = await supabase.from("reply_templates").select("id, body").order("created_at", { ascending: false });
    setErr(!!error);
    if (!error) setMine((data as Tpl[]) ?? []);
  }
  useEffect(() => { if (open) load(); }, [open]);

  async function save() {
    const { error } = await supabase.from("reply_templates").insert({ body: draft.trim() });
    setErr(!!error);
    if (!error) load();
  }
  async function remove(id: number) {
    const { error } = await supabase.from("reply_templates").delete().eq("id", id);
    setErr(!!error);
    if (!error) setMine((m) => m.filter((x) => x.id !== id));
  }
  const pick = (text: string) => { onPick(text); setOpen(false); };

  return (
    <>
      <button type="button" className="icon-btn tpl-btn" aria-label={t("savedReplies")} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="reply" size={20} />
      </button>
      {open && (
        <div className="tpl-sheet" role="dialog" aria-label={t("savedReplies")}>
          <div className="row between"><b>{t("savedReplies")}</b>
            <button type="button" className="icon-btn" aria-label={t("closePanel")} onClick={() => setOpen(false)}><Icon name="x" size={18} /></button>
          </div>
          {err && <div className="error" role="alert">{t("error")}</div>}
          <span className="field-label">{t("myReplies")}</span>
          {mine.length === 0 ? <p className="hint">{t("noSavedReplies")}</p> : (
            <ul className="tpl-list">
              {mine.map((x) => (
                <li key={x.id}>
                  <button type="button" className="tpl-item" onClick={() => pick(x.body)} dir="auto">{x.body}</button>
                  <button type="button" className="icon-btn" aria-label={t("delete")} onClick={() => remove(x.id)}><Icon name="trash" size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          {draft.trim() && <button type="button" className="btn small" onClick={save}><Icon name="plus" size={16} />{t("saveAsReply")}</button>}
          <span className="field-label">{t("builtInReplies")}</span>
          <ul className="tpl-list">
            {BUILT_IN.map((k) => <li key={k}><button type="button" className="tpl-item" onClick={() => pick(t(k))}>{t(k)}</button></li>)}
          </ul>
        </div>
      )}
    </>
  );
}
