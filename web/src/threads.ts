import { supabase, Thread } from "./supabase";

// Unread (0016): a thread is unread for me when someone else wrote last and I have not opened it since.
// If thread_reads is not available yet, nothing is marked unread (the app still works).
export async function withUnread(list: Thread[], me: string | undefined): Promise<Thread[]> {
  if (!me || !list.length) return list;
  const { data, error } = await supabase.from("thread_reads").select("thread_id, read_at").in("thread_id", list.map((t) => t.id));
  if (error) return list;
  const seen = new Map((data as { thread_id: number; read_at: string }[]).map((r) => [r.thread_id, r.read_at]));
  return list.map((t) => {
    const read = seen.get(t.id);
    const fromOther = !!t.last_sender && t.last_sender !== me;
    return { ...t, unread: fromOther && (!read || new Date(read) < new Date(t.updated_at)) };
  });
}

export async function markRead(threadId: number) {
  await supabase.rpc("mark_thread_read", { p_thread_id: threadId });   // best effort; a failure only keeps the dot
}

/** Student: own threads, newest first. */
export async function myThreads(me: string | undefined, limit = 200): Promise<Thread[] | null> {
  const { data, error } = await supabase.from("threads").select("*").order("updated_at", { ascending: false }).limit(limit);
  if (error) return null;
  return withUnread((data as Thread[]) ?? [], me);
}

/** Auto subjects of structured requests are bilingual ("غياب / Absence"): show the reader's half. */
export function subjectText(th: Thread, lang: "ar" | "en") {
  if (th.kind && th.kind !== "question" && th.subject.includes(" / ")) return th.subject.split(" / ")[lang === "ar" ? 0 : 1];
  return th.subject;
}
