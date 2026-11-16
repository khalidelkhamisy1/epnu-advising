import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import { StatusBadge } from "../components/Layout";
import { fmtDate, fmtTime, Key, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { DeanThread as Thread, getThread } from "./data";

// Step 18: a conversation, read-only, for the dean and the admin. The server refuses psychological-support ones.
const ROLE: Record<string, Key> = { advisor: "roleAdvisor", coordinator: "roleCoordinator", attendance: "roleAttendance", admin: "roleAdmin" };

export default function DeanThread() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const id = Number(useParams().id);
  const [th, setTh] = useState<Thread | null>(null);
  const [err, setErr] = useState<"" | "error" | "gone">("");

  useEffect(() => {
    getThread(id).then(({ data, error }) => {
      if (error) return setErr("error");
      if (!data) return setErr("gone");
      setTh(data as Thread);
    });
  }, [id]);

  return (
    <div className="stack dean narrow-col">
      <button className="btn ghost small" onClick={() => nav(-1)}><Icon name="back" />{t("back")}</button>
      {err === "error" && <div className="error" role="alert">{t("error")}</div>}
      {err === "gone" && <p className="notice">{t("deanThreadGone")}</p>}
      {!th && !err && <div className="skeleton" style={{ height: 200 }} />}
      {th && (
        <>
          <div className="card stack">
            <div className="row between"><b dir="auto">{th.subject}</b><StatusBadge status={th.status} /></div>
            <span className="list-meta">{t(kindOf(th.kind).label)} · <bdi>{th.student_name ?? th.student_id}</bdi> · <bdi dir="ltr">{th.student_id}</bdi> · <bdi dir="ltr">{th.group ?? ""}</bdi></span>
            <span className="badge needs" style={{ alignSelf: "flex-start" }}><Icon name="lock" size={14} />{t("deanReadOnly")}</span>
          </div>
          <div className="messages">
            {th.messages.map((m) => (
              <div key={m.id} className={`bubble ${m.from_student ? "theirs" : "mine"}`}>
                <div className="bubble-who" style={m.from_student ? undefined : { color: "inherit" }}>
                  <bdi dir="auto">{m.who ?? (m.from_student ? t("student") : "—")}</bdi>
                  {m.role && <span className="bubble-role" style={{ color: "inherit", opacity: .8 }}>{t(ROLE[m.role])}</span>}
                </div>
                <div dir="auto">{m.body}</div>
                <div className="bubble-meta">{fmtDate(m.at, lang)} {fmtTime(m.at, lang)}</div>
              </div>
            ))}
          </div>
          {th.closed_at && <p className="hint">{t("deanClosedBy")} <bdi>{th.closed_by ?? ""}</bdi> · {fmtDate(th.closed_at, lang)}</p>}
        </>
      )}
    </div>
  );
}
