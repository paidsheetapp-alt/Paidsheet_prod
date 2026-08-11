import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Coins } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { CardListSkeleton, LoadError } from "@/components/ui/query-state";
import { PullToRefresh } from "@/components/PullToRefresh";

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

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

async function fetchMyBids(): Promise<BidRow[]> {
  const user = await currentUser();
  if (!user) return [];
  const { data: bs, error } = await supabase
    .from("bids")
    .select("*")
    .eq("doer_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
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
  return list.map((b) => ({ ...b, task: tasksMap.get(b.task_id) ?? null }));
}

const MyBids = () => {
  const queryClient = useQueryClient();
  const { data: bids = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["my-bids"],
    queryFn: fetchMyBids,
  });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const invalidate = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(
        () => queryClient.invalidateQueries({ queryKey: ["my-bids"] }),
        400,
      );
    };
    const ch = supabase
      .channel("my-bids")
      .on("postgres_changes", { event: "*", schema: "public", table: "bids" }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, invalidate)
      .subscribe();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(ch);
    };
  }, [queryClient]);

  return (
    <PullToRefresh onRefresh={() => refetch()}>
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-1">Bids placed</h1>
      <p className="text-sm text-muted-foreground mb-4">Tasks you've bid on.</p>

      {isLoading ? (
        <CardListSkeleton rows={4} />
      ) : isError ? (
        <LoadError onRetry={() => refetch()} message="Couldn't load your bids. Check your connection and try again." />
      ) : bids.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground mb-4">You haven't placed any bids yet.</p>
          <Link to="/browse">
            <Button className="rounded-2xl bg-gradient-gold text-primary-foreground shadow-gold">Find a task</Button>
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {bids.map((b) => {
            const inner = (
              <>
                <div className="mb-1 flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-snug">{b.task?.title ?? "Task"}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    <Coins className="h-3 w-3" /> ₹{Number(b.amount).toFixed(0)}
                  </span>
                </div>
                {b.message && <p className="line-clamp-2 text-sm text-muted-foreground">{b.message}</p>}
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_STYLES[b.status] ?? "bg-muted text-muted-foreground"}`}>
                    {STATUS_LABEL[b.status] ?? cap(b.status)}
                  </span>
                  {b.task && (
                    <span className="text-muted-foreground">Task: {cap(b.task.status)}</span>
                  )}
                </div>
              </>
            );
            return (
              <li key={b.id} className="cv-auto">
                {b.task ? (
                  <Link
                    to={`/task/${b.task.id}`}
                    className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div className="block rounded-2xl border border-border bg-card p-4 opacity-70">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
    </PullToRefresh>
  );
};

export default MyBids;
