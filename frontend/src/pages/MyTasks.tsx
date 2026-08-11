import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { Coins, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardListSkeleton, LoadError } from "@/components/ui/query-state";
import { PullToRefresh } from "@/components/PullToRefresh";

type Task = {
  id: string;
  title: string;
  description: string | null;
  base_amount: number;
  status: string;
  created_at: string;
};

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  assigned: "Assigned",
  completed: "Completed",
  cancelled: "Cancelled",
};

async function fetchMyTasks(): Promise<{ tasks: Task[]; bidCounts: Record<string, number> }> {
  const user = await currentUser();
  if (!user) return { tasks: [], bidCounts: {} };
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("asker_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const tasks = (data ?? []) as Task[];
  const bidCounts: Record<string, number> = {};
  if (tasks.length) {
    const { data: bids } = await supabase
      .from("bids")
      .select("task_id")
      .in("task_id", tasks.map((d) => d.id));
    bids?.forEach((b) => { bidCounts[b.task_id] = (bidCounts[b.task_id] ?? 0) + 1; });
  }
  return { tasks, bidCounts };
}

const MyTasks = () => {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-tasks"],
    queryFn: fetchMyTasks,
  });
  const tasks = data?.tasks ?? [];
  const bidCounts = data?.bidCounts ?? {};
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const invalidate = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(
        () => queryClient.invalidateQueries({ queryKey: ["my-tasks"] }),
        400,
      );
    };
    const ch = supabase
      .channel("my-tasks")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "bids" }, invalidate)
      .subscribe();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(ch);
    };
  }, [queryClient]);

  return (
    <PullToRefresh onRefresh={() => refetch()}>
    <div className="px-5 pt-4 animate-fade-in">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">My tasks</h1>
          <p className="text-sm text-muted-foreground">Tasks you've posted.</p>
        </div>
        <Link to="/post-task">
          <Button size="sm" className="rounded-full bg-gradient-gold text-primary-foreground shadow-gold">
            <Plus className="h-4 w-4" /> New
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <CardListSkeleton rows={4} />
      ) : isError ? (
        <LoadError onRetry={() => refetch()} message="Couldn't load your tasks. Check your connection and try again." />
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground mb-4">No tasks yet. Post your first one!</p>
          <Link to="/post-task">
            <Button className="rounded-2xl bg-gradient-gold text-primary-foreground shadow-gold">Post a task</Button>
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {tasks.map((t) => (
            <li key={t.id} className="cv-auto">
              <Link
                to={`/task/${t.id}`}
                className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40"
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-snug">{t.title}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    <Coins className="h-3 w-3" /> ₹{Number(t.base_amount).toFixed(0)}
                  </span>
                </div>
                {t.description && <p className="line-clamp-2 text-sm text-muted-foreground">{t.description}</p>}
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${
                    t.status === "open" ? "bg-primary/15 text-primary" :
                    t.status === "assigned" ? "bg-success/15 text-success" :
                    "bg-muted text-muted-foreground"
                  }`}>
                    {STATUS_LABEL[t.status] ?? t.status}
                  </span>
                  <span className="text-muted-foreground">{bidCounts[t.id] ?? 0} bids</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
    </PullToRefresh>
  );
};

export default MyTasks;
