import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { MessageCircle } from "lucide-react";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe, DEMO_USER_ID } from "@/lib/demoStore";

type Conv = {
  id: string;
  task_id: string;
  asker_id: string;
  doer_id: string;
  created_at: string;
  task?: { title: string };
  other?: { id: string; full_name: string | null };
  last?: { content: string | null; image_url: string | null; created_at: string } | null;
};

const Chats = () => {
  const [convs, setConvs] = useState<Conv[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (DEMO_MODE) {
        setMe(DEMO_USER_ID);
        const list = demoStore.listMyConversations() as unknown as Conv[];
        const taskMap = new Map(list.map((c) => [c.task_id, demoStore.getTask(c.task_id)]));
        const otherIds = list.map((c) => (c.asker_id === DEMO_USER_ID ? c.doer_id : c.asker_id));
        const profs = demoStore.getProfiles(Array.from(new Set(otherIds)));
        const pMap = new Map(profs.map((p) => [p.id, p]));
        const lastMap = demoStore.lastMessageByConv(list.map((c) => c.id));
        list.forEach((c) => {
          c.task = taskMap.get(c.task_id) as any;
          const otherId = c.asker_id === DEMO_USER_ID ? c.doer_id : c.asker_id;
          c.other = pMap.get(otherId) as any;
          c.last = lastMap[c.id] ?? null;
        });
        setConvs(list);
        setLoading(false);
        return;
      }
      const user = await fetchMe();
      if (!user) return;
      setMe(user.id);
      const { data } = await supabase
        .from("conversations")
        .select("*")
        .order("created_at", { ascending: false });
      const list = (data ?? []) as Conv[];

      if (list.length) {
        const taskIds = list.map((c) => c.task_id);
        const otherIds = list.map((c) => (c.asker_id === user.id ? c.doer_id : c.asker_id));
        const [{ data: tasks }, { data: profs }] = await Promise.all([
          supabase.from("tasks").select("id, title").in("id", taskIds),
          supabase.from("profiles").select("id, full_name").in("id", otherIds),
        ]);
        const tMap = new Map(tasks?.map((t) => [t.id, t]));
        const pMap = new Map(profs?.map((p) => [p.id, p]));
        list.forEach((c) => {
          c.task = tMap.get(c.task_id) as any;
          const otherId = c.asker_id === user.id ? c.doer_id : c.asker_id;
          c.other = pMap.get(otherId) as any;
        });

        const { data: msgs } = await supabase
          .from("messages")
          .select("conversation_id, content, image_url, created_at")
          .in("conversation_id", list.map((c) => c.id))
          .order("created_at", { ascending: false });
        const lastMap = new Map<string, any>();
        msgs?.forEach((m) => {
          if (!lastMap.has(m.conversation_id)) lastMap.set(m.conversation_id, m);
        });
        list.forEach((c) => (c.last = lastMap.get(c.id) ?? null));
      }
      setConvs(list);
      setLoading(false);
    };
    load();
    if (DEMO_MODE) return subscribe(load);
    const ch = supabase
      .channel("chats-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-1">Chats</h1>
      <p className="text-sm text-muted-foreground mb-4">Conversations from accepted bids.</p>

      {loading ? (
        <p className="text-center text-sm text-muted-foreground py-10">Loading…</p>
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
            const role = c.asker_id === me ? "Doer" : "Asker";
            const preview = c.last?.image_url ? "📷 Photo" : c.last?.content ?? "Say hi 👋";
            return (
              <li key={c.id}>
                <Link
                  to={`/chat/${c.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 transition hover:border-primary/40"
                >
                  <Avatar className="h-12 w-12 border border-primary/20 bg-gradient-gold-soft">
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
  );
};

export default Chats;
