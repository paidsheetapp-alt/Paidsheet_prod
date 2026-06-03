import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coins } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe } from "@/lib/demoStore";

type BidRow = {
  id: string;
  task_id: string;
  amount: number;
  status: string;
  created_at: string;
  message: string | null;
  task: { id: string; title: string; status: string; base_amount: number } | null;
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-primary/15 text-primary",
  accepted: "bg-success/15 text-success",
  rejected: "bg-muted text-muted-foreground",
};

const MyBids = () => {
  const [bids, setBids] = useState<BidRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (DEMO_MODE) {
        const list = demoStore.listMyBids().map((b) => ({
          id: b.id,
          task_id: b.task_id,
          amount: b.amount,
          status: b.status,
          created_at: b.created_at,
          message: b.message,
          task: b.task ? { id: b.task.id, title: b.task.title, status: b.task.status, base_amount: b.task.base_amount } : null,
        }));
        setBids(list);
        setLoading(false);
        return;
      }
      const user = await fetchMe();
      if (!user) return;
      const { data: bs } = await supabase
        .from("bids")
        .select("*")
        .eq("doer_id", user.id)
        .order("created_at", { ascending: false });
      const list = (bs ?? []) as any[];
      const taskIds = Array.from(new Set(list.map((b) => b.task_id)));
      let tasksMap = new Map<string, any>();
      if (taskIds.length) {
        const { data: tasks } = await supabase
          .from("tasks")
          .select("id, title, status, base_amount")
          .in("id", taskIds);
        tasksMap = new Map((tasks ?? []).map((t) => [t.id, t]));
      }
      setBids(list.map((b) => ({ ...b, task: tasksMap.get(b.task_id) ?? null })));
      setLoading(false);
    };
    load();
    if (DEMO_MODE) return subscribe(load);
    const ch = supabase
      .channel("my-bids")
      .on("postgres_changes", { event: "*", schema: "public", table: "bids" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-1">Bids placed</h1>
      <p className="text-sm text-muted-foreground mb-4">Tasks you've bid on.</p>

      {loading ? (
        <p className="text-center text-sm text-muted-foreground py-10">Loading…</p>
      ) : bids.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          You haven't placed any bids yet. Head to Browse and find a task!
        </div>
      ) : (
        <ul className="space-y-3">
          {bids.map((b) => (
            <li key={b.id}>
              <Link
                to={b.task ? `/task/${b.task.id}` : "#"}
                className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40"
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-snug">{b.task?.title ?? "Task"}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    <Coins className="h-3 w-3" /> ₹{Number(b.amount).toFixed(0)}
                  </span>
                </div>
                {b.message && <p className="line-clamp-2 text-sm text-muted-foreground">{b.message}</p>}
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_STYLES[b.status] ?? "bg-muted text-muted-foreground"}`}>
                    {b.status}
                  </span>
                  {b.task && (
                    <span className="text-muted-foreground">task: {b.task.status}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default MyBids;
