import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { getBlockedIds } from "@/lib/moderation";
import { Coins, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { CATEGORIES, getCategory, type CategoryId } from "@/lib/categories";
import { CardListSkeleton, LoadError } from "@/components/ui/query-state";
import { PullToRefresh } from "@/components/PullToRefresh";

type Task = {
  id: string;
  title: string;
  description: string | null;
  base_amount: number;
  status: string;
  category: string | null;
  created_at: string;
  asker_id: string;
  asker?: { full_name: string | null; branch: string | null };
};

// Loads open tasks for the current user, filtering out their own tasks, tasks
// they've already bid on, and blocked users. Runs the independent reads in
// parallel to avoid a serial waterfall.
async function fetchBrowse(): Promise<{ tasks: Task[]; me: string | null }> {
  const user = await currentUser();
  const me = user?.id ?? null;
  const { data, error } = await supabase
    .from("tasks")
    .select("id,title,description,base_amount,status,category,created_at,asker_id")
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) throw error;

  let list = (data ?? []).filter((t) => t.asker_id !== me) as Task[];
  if (user) {
    const [{ data: myBids }, blockedIds] = await Promise.all([
      supabase.from("bids").select("task_id").eq("doer_id", user.id),
      getBlockedIds(),
    ]);
    const bidIds = new Set((myBids ?? []).map((b) => b.task_id));
    list = list.filter((t) => !bidIds.has(t.id) && !blockedIds.has(t.asker_id));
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
  return { tasks: list, me };
}

const Browse = () => {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["browse"],
    queryFn: fetchBrowse,
  });
  const tasks = data?.tasks ?? [];
  const me = data?.me ?? null;

  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const mountedAt = useRef<number>(Date.now());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Realtime: when a task is inserted/changed, refresh the cached list (debounced
  // so a burst of events triggers a single refetch) and surface a toast + "New"
  // badge for freshly posted tasks.
  useEffect(() => {
    const invalidate = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(
        () => queryClient.invalidateQueries({ queryKey: ["browse"] }),
        400,
      );
    };

    const handleInsert = async (payload: any) => {
      const t = payload.new as Task;
      if (!t || t.status !== "open" || t.asker_id === me) return;
      invalidate();
      setFreshIds((prev) => new Set(prev).add(t.id));
      if (new Date(t.created_at).getTime() >= mountedAt.current - 2000) {
        const { data: prof } = await supabase
          .from("profiles").select("full_name").eq("id", t.asker_id).maybeSingle();
        toast(`🆕 New task: ${t.title}`, {
          description: `by ${prof?.full_name ?? "a DTU student"} · ₹${Number(t.base_amount).toFixed(0)}+`,
        });
      }
      setTimeout(() => {
        setFreshIds((prev) => {
          const next = new Set(prev);
          next.delete(t.id);
          return next;
        });
      }, 8000);
    };

    const ch = supabase
      .channel("tasks-browse-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tasks" }, handleInsert)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tasks" }, invalidate)
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(ch);
    };
  }, [me, queryClient]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tasks.filter((t) => {
      if (cat !== "all" && (t.category ?? "other") !== cat) return false;
      if (!needle) return true;
      return (
        t.title.toLowerCase().includes(needle) ||
        t.description?.toLowerCase().includes(needle) ||
        t.asker?.full_name?.toLowerCase().includes(needle) ||
        getCategory(t.category).label.toLowerCase().includes(needle)
      );
    });
  }, [tasks, q, cat]);

  const counts = useMemo(
    () =>
      tasks.reduce<Record<string, number>>((acc, t) => {
        const k = t.category ?? "other";
        acc[k] = (acc[k] ?? 0) + 1;
        return acc;
      }, {}),
    [tasks],
  );

  return (
    <PullToRefresh onRefresh={() => refetch()}>
    <div className="px-5 pt-4 animate-fade-in">
      <div className="mb-1 flex items-center gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight">Browse tasks</h1>
        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-gold-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> LIVE
        </span>
      </div>
      <p className="text-sm text-muted-foreground mb-4">Open tasks from DTU students. New tasks appear instantly.</p>

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title, description, person…"
          className="h-11 pl-9 rounded-xl border-input bg-input"
        />
      </div>

      <div className="-mx-5 mb-4 overflow-x-auto px-5 pb-1">
        <div className="flex gap-2 w-max">
          <button
            type="button"
            onClick={() => setCat("all")}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
              cat === "all"
                ? "border-primary bg-gradient-gold-soft text-primary shadow-gold"
                : "border-border bg-card text-muted-foreground hover:border-primary/40"
            }`}
          >
            All <span className="opacity-60">· {tasks.length}</span>
          </button>
          {CATEGORIES.map((c) => {
            const active = cat === c.id;
            const n = counts[c.id] ?? 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                  active
                    ? "border-primary bg-gradient-gold-soft text-primary shadow-gold"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40"
                }`}
              >
                <span>{c.emoji}</span>
                {c.label}
                {n > 0 && <span className="opacity-60">· {n}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <CardListSkeleton rows={5} />
      ) : isError ? (
        <LoadError onRetry={() => refetch()} message="Couldn't load tasks. Check your connection and try again." />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          {q.trim() || cat !== "all"
            ? "No tasks match your filters. Try clearing the search or picking another category."
            : "No open tasks right now. New ones show up here the moment they're posted."}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((t) => {
            const isFresh = freshIds.has(t.id);
            return (
              <li key={t.id} className={isFresh ? "cv-auto animate-fade-in" : "cv-auto"}>
                <Link
                  to={`/task/${t.id}`}
                  className={`block rounded-2xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-gold ${
                    isFresh ? "border-primary/60 shadow-gold ring-1 ring-primary/30" : "border-border"
                  }`}
                >
                  <div className="mb-1 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-semibold leading-snug truncate">{t.title}</h3>
                      {isFresh && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary-foreground">
                          <Sparkles className="h-2.5 w-2.5" /> New
                        </span>
                      )}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-2.5 py-1 text-xs font-semibold text-primary">
                      <Coins className="h-3 w-3" /> ₹{Number(t.base_amount).toFixed(0)}+
                    </span>
                  </div>
                  {t.description && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground truncate">
                      by {t.asker?.full_name ?? "Student"} · {t.asker?.branch ?? "DTU"}
                    </p>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {getCategory(t.category).emoji} {getCategory(t.category).label}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
    </PullToRefresh>
  );
};

export default Browse;
