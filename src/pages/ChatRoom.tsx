import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ArrowLeft, Check, CheckCheck, ImageIcon, Send } from "lucide-react";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe, DEMO_USER_ID } from "@/lib/demoStore";

type Msg = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
};

const ChatRoom = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [other, setOther] = useState<{ full_name: string | null } | null>(null);
  const [task, setTask] = useState<{ title: string; base_amount: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherLastReadAt, setOtherLastReadAt] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load conversation, messages, set up realtime (messages + conversation + presence + typing)
  useEffect(() => {
    let cleanupDemo: (() => void) | undefined;
    const init = async () => {
      if (!id) return;
      if (DEMO_MODE) {
        setMe(DEMO_USER_ID);
        const c = demoStore.getConversation(id);
        if (!c) { toast.error("Conversation not found"); navigate("/chats", { replace: true }); return; }
        const oId = c.asker_id === DEMO_USER_ID ? c.doer_id : c.asker_id;
        setOtherId(oId);
        const prof = demoStore.getProfile(oId);
        setOther(prof ? { full_name: prof.full_name } : null);
        const t = demoStore.getTask(c.task_id);
        if (t) setTask({ title: t.title, base_amount: t.base_amount });
        const refresh = () => setMsgs(demoStore.listMessages(id) as unknown as Msg[]);
        refresh();
        cleanupDemo = subscribe(refresh);
        return;
      }
      const user = await fetchMe();
      if (!user) return;
      setMe(user.id);
      const { data: c } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
      if (!c) { toast.error("Conversation not found"); navigate("/chats", { replace: true }); return; }
      const oId = c.asker_id === user.id ? c.doer_id : c.asker_id;
      setOtherId(oId);
      const isAsker = c.asker_id === user.id;
      setOtherLastReadAt(isAsker ? (c as any).doer_last_read_at : (c as any).asker_last_read_at);

      const [{ data: prof }, { data: t }] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", oId).maybeSingle(),
        supabase.from("tasks").select("title, base_amount").eq("id", c.task_id).maybeSingle(),
      ]);
      setOther(prof);
      setTask(t as any);
      const { data: m } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true });
      setMsgs((m ?? []) as Msg[]);

      // Mark conversation as read immediately on open
      supabase.rpc("mark_conversation_read", { _conv_id: id });
    };
    init();

    if (DEMO_MODE) {
      return () => { cleanupDemo?.(); };
    }

    // Poll for new messages every 500ms (instant feel without realtime)
    const pollInterval = setInterval(async () => {
      if (!id) return;
      const { data: m } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true });
      
      if (m) {
        setMsgs(m as Msg[]);
      }
    }, 500);

    const ch = supabase.channel(`chat-room-${id}`, {
      config: { presence: { key: "" }, broadcast: { self: false } },
    });
    channelRef.current = ch;

    ch.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` },
      (payload) => {
        const m = payload.new as Msg;
        setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        // If message is from the other user, mark conversation as read
        if (me && m.sender_id !== me) {
          supabase.rpc("mark_conversation_read", { _conv_id: id });
        }
      },
    );

    ch.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${id}` },
      (payload) => {
        const c: any = payload.new;
        if (!me) return;
        const isAsker = c.asker_id === me;
        setOtherLastReadAt(isAsker ? c.doer_last_read_at : c.asker_last_read_at);
      },
    );

    ch.on("broadcast", { event: "typing" }, (payload) => {
      const fromId = (payload.payload as any)?.userId;
      if (fromId && fromId !== me && fromId === otherIdRef.current) {
        setOtherTyping(true);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setOtherTyping(false), 2500);
      }
    });

    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, Array<{ userId?: string }>>;
      const online = Object.values(state).some((arr) =>
        arr.some((p) => p.userId && p.userId === otherIdRef.current),
      );
      setOtherOnline(online);
    });

    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        if (me) await ch.track({ userId: me, at: Date.now() });
      }
    });

    return () => {
      clearInterval(pollInterval);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate]);

  // Keep a ref of otherId so the channel handlers (created once) always see latest value
  const otherIdRef = useRef<string | null>(null);
  useEffect(() => { otherIdRef.current = otherId; }, [otherId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [msgs, otherTyping]);

  // Mark read again whenever we receive new messages from other
  useEffect(() => {
    if (DEMO_MODE || !id || !me || msgs.length === 0) return;
    const last = msgs[msgs.length - 1];
    if (last.sender_id !== me) {
      supabase.rpc("mark_conversation_read", { _conv_id: id });
    }
  }, [msgs, me, id]);

  const broadcastTyping = () => {
    if (DEMO_MODE || !me || !channelRef.current) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1200) return;
    lastTypingSentRef.current = now;
    channelRef.current.send({ type: "broadcast", event: "typing", payload: { userId: me } });
  };

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = text.trim();
    if (!content || sending || !id || !me) return;
    setSending(true);
    setText("");
    if (DEMO_MODE) {
      demoStore.sendMessage({ conversation_id: id, content });
      setSending(false);
      return;
    }
    const { error } = await supabase.from("messages").insert({
      conversation_id: id, sender_id: me, content,
    });
    setSending(false);
    if (error) toast.error(error.message);
  };

  const uploadFile = async (file: File) => {
    if (!me || !id) return;
    
    // Check file type
    const isImage = file.type.startsWith("image/");
    const isPDF = file.type === "application/pdf";
    
    if (!isImage && !isPDF) { 
      toast.error("Only images and PDFs are allowed"); 
      return; 
    }
    
    if (file.size > 10 * 1024 * 1024) { 
      toast.error("File must be under 10MB"); 
      return; 
    }
    
    setUploading(true);
    
    if (DEMO_MODE) {
      const reader = new FileReader();
      reader.onload = () => {
        demoStore.sendMessage({ 
          conversation_id: id, 
          image_url: isImage ? String(reader.result) : null,
          content: isPDF ? `[PDF: ${file.name}]` : null
        });
        setUploading(false);
      };
      reader.readAsDataURL(file);
      return;
    }
    
    const ext = file.name.split(".").pop() || (isImage ? "jpg" : "pdf");
    const folder = isImage ? "chat-images" : "chat-files";
    const path = `${me}/${id}/${Date.now()}.${ext}`;
    
    const { error: upErr } = await supabase.storage
      .from(folder)
      .upload(path, file, { contentType: file.type });
    
    if (upErr) { 
      setUploading(false); 
      toast.error(upErr.message); 
      return; 
    }
    
    const { error } = await supabase.from("messages").insert({
      conversation_id: id, 
      sender_id: me, 
      image_url: isImage ? path : null,
      content: isPDF ? `📎 ${file.name}` : null,
    });
    
    setUploading(false);
    if (error) toast.error(error.message);
  };

  const SignedImage = ({ path }: { path: string }) => {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
      let cancelled = false;
      if (/^(https?:|data:)/.test(path)) { setUrl(path); return; }
      supabase.storage.from("chat-images").createSignedUrl(path, 3600).then(({ data }) => {
        if (!cancelled) setUrl(data?.signedUrl ?? null);
      });
      return () => { cancelled = true; };
    }, [path]);
    if (!url) return <div className="h-40 w-40 animate-pulse rounded-lg bg-muted" />;
    return <img src={url} alt="shared" className="max-h-72 rounded-lg object-cover" loading="lazy" />;
  };

  const initials = (other?.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("");

  // Find my last message that's been read by the other (for the single "Read" indicator)
  const myMessages = msgs.filter((m) => m.sender_id === me);
  const lastMine = myMessages[myMessages.length - 1];
  const lastMineReadByOther =
    !!lastMine && !!otherLastReadAt && new Date(otherLastReadAt) >= new Date(lastMine.created_at);

  const presenceLabel = otherTyping
    ? "typing…"
    : otherOnline
      ? "online"
      : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border/60 bg-background/90 px-4 py-3 backdrop-blur">
        <button onClick={() => navigate(-1)} className="rounded-full p-2 hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="relative">
          <Avatar className="h-9 w-9 border border-primary/20 bg-gradient-gold-soft">
            <AvatarFallback className="bg-transparent text-xs font-semibold text-primary">{initials || "?"}</AvatarFallback>
          </Avatar>
          {otherOnline && (
            <span
              aria-label="Online"
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-emerald-500"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{other?.full_name ?? "Student"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {presenceLabel ? (
              <span className={otherTyping ? "text-primary" : "text-emerald-500"}>{presenceLabel}</span>
            ) : (
              task?.title
            )}
          </p>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {msgs.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-10">Say hi 👋 — start the conversation.</p>
        ) : (
          msgs.map((m) => {
            const mine = m.sender_id === me;
            const isLastMine = mine && lastMine?.id === m.id;
            const seen = isLastMine && lastMineReadByOther;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${
                  mine
                    ? "bg-gradient-gold text-primary-foreground rounded-br-md"
                    : "bg-card border border-border rounded-bl-md"
                }`}>
                  {m.image_url ? (
                    <SignedImage path={m.image_url} />
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  )}
                  <div className={`mt-0.5 flex items-center gap-1 justify-end text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                    <span>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    {mine && (
                      seen ? (
                        <CheckCheck className="h-3 w-3" />
                      ) : isLastMine ? (
                        <Check className="h-3 w-3 opacity-80" />
                      ) : null
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {otherTyping && (
          <div className="flex justify-start">
            <div className="bg-card border border-border rounded-2xl rounded-bl-md px-3 py-2">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={send} className="sticky bottom-0 flex items-center gap-2 border-t border-border/60 bg-background/95 px-3 py-2 backdrop-blur">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadFile(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card hover:bg-muted disabled:opacity-50"
          aria-label="Send image"
        >
          <ImageIcon className="h-5 w-5 text-primary" />
        </button>
        <Input
          value={text}
          onChange={(e) => { setText(e.target.value); broadcastTyping(); }}
          placeholder={uploading ? "Uploading…" : "Message"}
          className="h-11 rounded-full border-input bg-input"
        />
        <Button
          type="submit"
          disabled={sending || !text.trim()}
          className="h-11 w-11 shrink-0 rounded-full bg-gradient-gold p-0 text-primary-foreground shadow-gold disabled:opacity-40"
          aria-label="Send"
        >
          <Send className="h-5 w-5" />
        </Button>
      </form>
    </div>
  );
};

export default ChatRoom;
