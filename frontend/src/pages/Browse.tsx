import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { Coins, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe } from "@/lib/demoStore";
import { toast } from "sonner";
import { CATEGORIES, getCategory, type CategoryId } from "@/lib/categories";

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

const Browse = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const meRef = useRef<string | null>(null);
  const mountedAt = useRef<number>(Date.now());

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
      const user = await fetchMe();
      meRef.current = user?.id ?? null;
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

    const handleInsert = async (payload: any) => {
      const t = payload.new as Task;
      if (!t || t.status !== "open") return;
      if (t.asker_id === meRef.current) return;

      // Fetch asker profile for the new card
      const { data: prof } = await supabase
        .from("profiles")
        .select("id, full_name, branch")
        .eq("id", t.asker_id)
        .maybeSingle();
      t.asker = prof ?? undefined;

      let inserted = false;
      setTasks((prev) => {
        if (prev.some((x) => x.id === t.id)) return prev;
        inserted = true;
        return [t, ...prev];
      });
      if (!inserted) return;

      setFreshIds((prev) => {
        const next = new Set(prev);
        next.add(t.id);
        return next;
      });
      if (new Date(t.created_at).getTime() >= mountedAt.current - 2000) {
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

    const handleChange = (payload: any) => {
      const t = payload.new as Task;
      if (!t) return;
      if (t.status && t.status !== "open") {
        setTasks((prev) => prev.filter((x) => x.id !== t.id));
        return;
      }
      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...t, asker: x.asker } : x)));
    };

    const ch = supabase
      .channel("tasks-browse-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tasks" }, handleInsert)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tasks" }, handleChange)
      .subscribe();

    return () => { supabase.removeChannel(ch); };
  }, []);

  const filtered = tasks.filter((t) => {
    if (cat !== "all" && (t.category ?? "other") !== cat) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (
      t.title.toLowerCase().includes(needle) ||
      t.description?.toLowerCase().includes(needle) ||
      t.asker?.full_name?.toLowerCase().includes(needle) ||
      getCategory(t.category).label.toLowerCase().includes(needle)
    );
  });

  const counts = tasks.reduce<Record<string, number>>((acc, t) => {
    const k = (t.category ?? "other");
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  return (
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

      {loading ? (
        <p className="text-center text-sm text-muted-foreground py-10">Loading…</p>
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
              <li key={t.id} className={isFresh ? "animate-fade-in" : undefined}>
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
  );
};

export default Browse;
