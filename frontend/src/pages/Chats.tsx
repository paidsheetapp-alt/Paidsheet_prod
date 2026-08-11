import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { getBlockedIds } from "@/lib/moderation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MessageCircle } from "lucide-react";
import { roleName } from "@/lib/roles";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadError } from "@/components/ui/query-state";
import { PullToRefresh } from "@/components/PullToRefresh";

type Conv = {
  id: string;
  task_id: string;
  asker_id: string;
  doer_id: string;
  created_at: string;
  task?: { title: string };
  other?: { id: string; full_name: string | null; avatar_url: string | null };
  last?: { content: string | null; image_url: string | null; created_at: string } | null;
};

async function fetchChats(): Promise<{ convs: Conv[]; me: string | null }> {
  const user = await currentUser();
  if (!user) return { convs: [], me: null };
  const [{ data, error }, blockedIds] = await Promise.all([
    supabase.from("conversations").select("id,task_id,asker_id,doer_id,created_at").order("created_at", { ascending: false }),
    getBlockedIds(),
  ]);
  if (error) throw error;
  const list = ((data ?? []) as Conv[]).filter((c) => {
    const otherId = c.asker_id === user.id ? c.doer_id : c.asker_id;
    return !blockedIds.has(otherId);
  });

  if (list.length) {
    const taskIds = list.map((c) => c.task_id);
    const otherIds = list.map((c) => (c.asker_id === user.id ? c.doer_id : c.asker_id));
    const [{ data: tasks }, { data: profs }, { data: msgs }] = await Promise.all([
      supabase.from("tasks").select("id, title").in("id", taskIds),
      supabase.from("profiles").select("id, full_name, avatar_url").in("id", otherIds),
      supabase
        .from("messages")
        .select("conversation_id, content, image_url, created_at")
        .in("conversation_id", list.map((c) => c.id))
        .order("created_at", { ascending: false }),
    ]);
    const tMap = new Map(tasks?.map((t) => [t.id, t]));
    const pMap = new Map(profs?.map((p) => [p.id, p]));
    const lastMap = new Map<string, any>();
    msgs?.forEach((m) => {
      if (!lastMap.has(m.conversation_id)) lastMap.set(m.conversation_id, m);
    });
    list.forEach((c) => {
      c.task = tMap.get(c.task_id) as any;
      const otherId = c.asker_id === user.id ? c.doer_id : c.asker_id;
      c.other = pMap.get(otherId) as any;
      c.last = lastMap.get(c.id) ?? null;
    });
  }
  return { convs: list, me: user.id };
}

const Chats = () => {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["chats"],
    queryFn: fetchChats,
  });
  const convs = data?.convs ?? [];
  const me = data?.me ?? null;
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refresh the list when messages/conversations change. Debounced so a burst of
  // events collapses into a single refetch instead of one reload per event.
  useEffect(() => {
    const invalidate = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(
        () => queryClient.invalidateQueries({ queryKey: ["chats"] }),
        400,
      );
    };
    const ch = supabase
      .channel("chats-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, invalidate)
      .subscribe();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(ch);
    };
  }, [queryClient]);

  return (
    <PullToRefresh onRefresh={() => refetch()}>
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-1">Chats</h1>
      <p className="text-sm text-muted-foreground mb-4">Conversations from accepted bids.</p>

      {isLoading ? (
        <ul className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </li>
          ))}
        </ul>
      ) : isError ? (
        <LoadError onRetry={() => refetch()} message="Couldn't load chats. Check your connection and try again." />
      ) : convs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          <MessageCircle className="mx-auto mb-3 h-8 w-8 opacity-50" />
          No chats yet. Accept a bid or get a bid accepted to start chatting.
        </div>
      ) : (
        <ul className="space-y-2">
          {convs.map((c) => {
            const name = c.other?.full_name ?? "Student";
            const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
            const role = c.asker_id === me ? roleName("doer") : roleName("asker");
            const preview = c.last?.image_url ? "📷 Photo" : c.last?.content ?? "Say hi 👋";
            return (
              <li key={c.id} className="cv-auto">
                <Link
                  to={`/chat/${c.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 transition hover:border-primary/40"
                >
                  <Avatar className="h-12 w-12 border border-primary/20 bg-gradient-gold-soft">
                    {c.other?.avatar_url && <AvatarImage src={c.other.avatar_url} alt={name} />}
                    <AvatarFallback className="bg-transparent font-semibold text-primary">
                      {initials || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold">{name}</p>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{role}</span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{c.task?.title}</p>
                    <p className="truncate text-sm text-muted-foreground">{preview}</p>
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

export default Chats;
