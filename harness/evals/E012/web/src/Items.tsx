// the bad input: an unbounded list on a growing table, select *, and one count query per row (N+1)
export async function load(supabase: any, ws: { id: string }[]) {
  const all = await supabase.from("items").select("*").order("created_at");
  await Promise.all(ws.map(async (w) => supabase.from("items").select("id", { count: "exact", head: true }).eq("widget_id", w.id)));
  return all;
}
