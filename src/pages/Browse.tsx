import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Coins, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe } from "@/lib/demoStore";

type Task = {
  id: string;
  title: string;
  description: string | null;
  base_amount: number;
  status: string;
  created_at: string;
  asker_id: string;
  asker?: { full_name: string | null; branch: string | null };
};

const Browse = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    const load = async () => {
      if (DEMO_MODE) {
        const list = demoStore.listOpenTasksForBrowse() as unknown as Task[];
        const profs = demoStore.getProfiles(Array.from(new Set(list.map((t) => t.asker_id))));
        const map = new Map(profs.map((p) => [p.id, p]));
        list.forEach((t) => (t.asker = map.get(t.asker_id) as any));
        setTasks(list);
        setLoading(false);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      const { data } = await supabase
        .from("tasks")
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false });
      let list = (data ?? []).filter((t) => t.asker_id !== user?.id) as Task[];
      if (user) {
        const { data: myBids } = await supabase
          .from("bids")
          .select("task_id")
          .eq("doer_id", user.id);
        const bidIds = new Set((myBids ?? []).map((b) => b.task_id));
        list = list.filter((t) => !bidIds.has(t.id));
      }
      const ids = Array.from(new Set(list.map((t) => t.asker_id)));
      if (ids.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, branch")
          .in("id", ids);
        const map = new Map(profs?.map((p) => [p.id, p]));
        list.forEach((t) => (t.asker = map.get(t.asker_id) as any));
      }
      setTasks(list);
      setLoading(false);
    };
    load();
    if (DEMO_MODE) return subscribe(load);
    const ch = supabase
      .channel("tasks-browse")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const filtered = tasks.filter((t) =>
    !q.trim() || t.title.toLowerCase().includes(q.toLowerCase()) || t.description?.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-1">Browse tasks</h1>
      <p className="text-sm text-muted-foreground mb-4">Open tasks from DTU students. Place a bid to win it.</p>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks…"
          className="h-11 pl-9 rounded-xl border-input bg-input"
        />
      </div>

      {loading ? (
        <p className="text-center text-sm text-muted-foreground py-10">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No open tasks right now. Check back soon!
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((t) => (
            <li key={t.id}>
              <Link
                to={`/task/${t.id}`}
                className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 hover:shadow-gold"
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-snug">{t.title}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    <Coins className="h-3 w-3" /> ₹{Number(t.base_amount).toFixed(0)}+
                  </span>
                </div>
                {t.description && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  by {t.asker?.full_name ?? "Student"} · {t.asker?.branch ?? "DTU"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Browse;
