import { memo, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Check, CheckCheck, ImageIcon, Loader2, Minus, Plus, QrCode, Send, X } from "lucide-react";
import { toast } from "sonner";
import { ModerationMenu } from "@/components/ModerationMenu";
import { compressImage } from "@/lib/image";
import { uploadPaymentQr } from "@/lib/qr";
import { tapLight, notifyError } from "@/lib/haptics";

type Msg = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
  pending?: boolean; // optimistic image still uploading (client-only)
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

// Full-screen image lightbox with pinch / wheel / double-tap zoom and drag pan.
// Rendered over the whole app when a chat image is tapped. Self-contained: all
// gesture state lives in refs so pointer moves don't thrash React state.
const MIN_SCALE = 1;
const MAX_SCALE = 5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const ImageViewer = ({ url, onClose }: { url: string; onClose: () => void }) => {
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  // Active pointers (for pinch) and the last single-pointer position (for pan).
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const panStart = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const lastTap = useRef(0);

  // Close on Android back / Esc without leaving the chat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const reset = () => { setScale(1); setTx(0); setTy(0); };
  const zoomBy = (factor: number) =>
    setScale((s) => {
      const next = clamp(s * factor, MIN_SCALE, MAX_SCALE);
      if (next === 1) { setTx(0); setTy(0); }
      return next;
    });

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
      panStart.current = null;
    } else if (pointers.current.size === 1) {
      panStart.current = { x: e.clientX, y: e.clientY, tx, ty };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      setScale(clamp((dist / pinchStart.current.dist) * pinchStart.current.scale, MIN_SCALE, MAX_SCALE));
    } else if (pointers.current.size === 1 && panStart.current && scale > 1) {
      setTx(panStart.current.tx + (e.clientX - panStart.current.x));
      setTy(panStart.current.ty + (e.clientY - panStart.current.y));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) {
      panStart.current = null;
      if (scale <= 1) { setTx(0); setTy(0); }
    }
  };

  const onDoubleToggle = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) { scale > 1 ? reset() : setScale(2.5); }
    lastTap.current = now;
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 touch-none select-none"
      onClick={(e) => { if (e.target === e.currentTarget && scale <= 1) onClose(); }}
    >
      <div className="absolute right-3 z-10 flex gap-2" style={{ top: "calc(0.75rem + env(safe-area-inset-top, 0px))" }}>
        <button onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20">
          <Minus className="h-5 w-5" />
        </button>
        <button onClick={() => zoomBy(1.5)} aria-label="Zoom in"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20">
          <Plus className="h-5 w-5" />
        </button>
        <button onClick={onClose} aria-label="Close"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20">
          <X className="h-5 w-5" />
        </button>
      </div>
      <img
        src={url}
        alt="shared"
        draggable={false}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onDoubleToggle}
        onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        style={{
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          cursor: scale > 1 ? "grab" : "zoom-in",
          transition: pointers.current.size ? "none" : "transform 0.15s ease-out",
        }}
        className="max-h-[90vh] max-w-[100vw] object-contain"
      />
    </div>
  );
};

// Hoisted to module scope: defining these inside ChatRoom made React treat them
// as new component types on every render, remounting every image/bubble each
// time (a re-render storm on long chats). At module scope they're stable.
const SignedImage = ({ path, onOpen }: { path: string; onOpen?: (url: string) => void }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (/^(https?:|data:|blob:)/.test(path)) { setUrl(path); return; }
    supabase.storage.from("chat-images").createSignedUrl(path, 3600).then(({ data }) => {
      if (!cancelled) setUrl(data?.signedUrl ?? null);
    });
    return () => { cancelled = true; };
  }, [path]);
  if (!url) return <div className="h-40 w-40 animate-pulse rounded-lg bg-muted" />;
  // Blur-up reveal: hold a shimmering placeholder until the full image decodes,
  // then crossfade it in — no jarring pop-in, no grey box.
  return (
    <div className="relative min-h-[8rem] min-w-[8rem] overflow-hidden rounded-lg">
      {!loaded && <div className="absolute inset-0 animate-pulse bg-muted" />}
      <img
        src={url}
        alt="shared"
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onClick={() => onOpen?.(url)}
        className={`max-h-72 rounded-lg object-cover transition-opacity duration-500 ${
          onOpen ? "cursor-zoom-in" : ""
        } ${loaded ? "opacity-100 blur-0" : "opacity-0 blur-md"}`}
      />
    </div>
  );
};

// Memoized so unchanged bubbles don't re-render when a new message arrives or
// the typing indicator toggles. `cv-chat` skips paint/layout for offscreen rows.
const MessageBubble = memo(({ m, mine, isLastMine, seen, onOpenImage }: {
  m: Msg; mine: boolean; isLastMine: boolean; seen: boolean; onOpenImage: (url: string) => void;
}) => (
  <div className={`flex cv-chat ${mine ? "justify-end" : "justify-start"}`}>
    <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${
      mine
        ? "bg-gradient-gold text-primary-foreground rounded-br-md"
        : "bg-card border border-border rounded-bl-md"
    }`}>
      {m.image_url ? (
        <div className="relative">
          <SignedImage path={m.image_url} onOpen={m.pending ? undefined : onOpenImage} />
          {m.pending && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/40 backdrop-blur-[1px]">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words">{m.content}</p>
      )}
      <div className={`mt-0.5 flex items-center gap-1 justify-end text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
        <span>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        {mine && (seen ? <CheckCheck className="h-3 w-3" /> : isLastMine ? <Check className="h-3 w-3 opacity-80" /> : null)}
      </div>
    </div>
  </div>
));
MessageBubble.displayName = "MessageBubble";

const ChatRoom = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [other, setOther] = useState<{ full_name: string | null; avatar_url: string | null } | null>(null);
  const [task, setTask] = useState<{ title: string; base_amount: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [myQr, setMyQr] = useState<string | null>(null);
  const [qrConfirmOpen, setQrConfirmOpen] = useState(false);
  const [qrSending, setQrSending] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [otherOnline, setOtherOnline] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherLastReadAt, setOtherLastReadAt] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const qrFileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<string | null>(null);

  // Load conversation, messages, set up realtime (messages + conversation + presence + typing)
  useEffect(() => {
    const init = async () => {
      if (!id) return;
      const user = await currentUser();
      if (!user) return;
      setMe(user.id);
      meRef.current = user.id;
      setMyQr(user.payment_qr_url ?? null);
      const { data: c } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
      if (!c) { toast.error("Conversation not found"); navigate("/chats", { replace: true }); return; }
      const oId = c.asker_id === user.id ? c.doer_id : c.asker_id;
      setOtherId(oId);
      const isAsker = c.asker_id === user.id;
      setOtherLastReadAt(isAsker ? (c as any).doer_last_read_at : (c as any).asker_last_read_at);

      const [{ data: prof }, { data: t }, { data: m }] = await Promise.all([
        supabase.from("profiles").select("full_name, avatar_url").eq("id", oId).maybeSingle(),
        supabase.from("tasks").select("title, base_amount").eq("id", c.task_id).maybeSingle(),
        supabase.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true }),
      ]);
      setOther(prof as any);
      setTask(t as any);
      setMsgs((m ?? []) as Msg[]);

      // Mark conversation as read on open.
      supabase.rpc("mark_conversation_read", { _conv_id: id });
    };
    init();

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
        // If the new message is from the other user, mark the conversation read.
        if (meRef.current && m.sender_id !== meRef.current) {
          supabase.rpc("mark_conversation_read", { _conv_id: id });
        }
      },
    );

    ch.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${id}` },
      (payload) => {
        const c: any = payload.new;
        if (!meRef.current) return;
        const isAsker = c.asker_id === meRef.current;
        setOtherLastReadAt(isAsker ? c.doer_last_read_at : c.asker_last_read_at);
      },
    );

    ch.on("broadcast", { event: "typing" }, (payload) => {
      const fromId = (payload.payload as any)?.userId;
      if (fromId && fromId !== meRef.current && fromId === otherIdRef.current) {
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
        if (meRef.current) await ch.track({ userId: meRef.current, at: Date.now() });
      }
    });

    return () => {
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

  const broadcastTyping = () => {
    if (!me || !channelRef.current) return;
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
    const { data, error } = await supabase
      .from("messages")
      .insert({ conversation_id: id, sender_id: me, content })
      .select()
      .single();
    setSending(false);
    if (error) { toast.error(error.message); setText(content); return; }
    tapLight();
    // Optimistically show my own message immediately (realtime uses self:false).
    if (data) setMsgs((prev) => (prev.some((x) => x.id === (data as Msg).id) ? prev : [...prev, data as Msg]));
  };

  const uploadFile = async (file: File) => {
    if (!id || !me || uploading) return;
    if (!file.type.startsWith("image/")) { toast.error("Please pick an image file"); return; }
    if (file.size > MAX_IMAGE_BYTES) { toast.error("Image too large — max 5 MB"); return; }
    setUploading(true);
    // Show the photo instantly with a spinner overlay (optimistic UI) so sending
    // feels immediate even while it compresses + uploads in the background.
    const tempId = `temp-${crypto.randomUUID()}`;
    const localUrl = URL.createObjectURL(file);
    setMsgs((prev) => [...prev, {
      id: tempId,
      conversation_id: id,
      sender_id: me,
      content: null,
      image_url: localUrl,
      created_at: new Date().toISOString(),
      pending: true,
    }]);
    try {
      // Downscale before upload so sending a phone photo is fast.
      const img = await compressImage(file, { maxDim: 1280, quality: 0.8 });
      // Path convention required by storage RLS: {userId}/{conversationId}/{file}
      // — folder[1] must equal auth.uid() (INSERT/DELETE), folder[2] is the
      // conversation id used to authorize reads by participants.
      const ext = (img.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${me}/${id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("chat-images")
        .upload(path, img, { contentType: img.type, upsert: false });
      if (upErr) throw upErr;
      const { data, error } = await supabase
        .from("messages")
        .insert({ conversation_id: id, sender_id: me, image_url: path })
        .select()
        .single();
      if (error) throw error;
      // Swap the optimistic bubble for the real, persisted message.
      setMsgs((prev) => prev.map((x) => (x.id === tempId ? (data as Msg) : x)));
      URL.revokeObjectURL(localUrl);
      tapLight();
    } catch (err) {
      // Roll back the optimistic bubble on any failure.
      setMsgs((prev) => prev.filter((x) => x.id !== tempId));
      URL.revokeObjectURL(localUrl);
      notifyError();
      toast.error(err instanceof Error ? err.message : "Couldn't send image");
    } finally {
      setUploading(false);
    }
  };

  // Send an already-hosted image (e.g. the user's saved payment QR) as a message.
  // The public URL is stored directly in image_url; SignedImage renders http(s)
  // URLs as-is without needing a signed URL.
  const sendImageUrl = async (url: string) => {
    if (!id || !me) return;
    const { data, error } = await supabase
      .from("messages")
      .insert({ conversation_id: id, sender_id: me, image_url: url })
      .select()
      .single();
    if (error) { notifyError(); toast.error(error.message); return; }
    tapLight();
    if (data) setMsgs((prev) => (prev.some((x) => x.id === (data as Msg).id) ? prev : [...prev, data as Msg]));
  };

  // QR button: if a QR is already saved, confirm before sending it. Otherwise
  // let the user pick one now — it's uploaded, saved to their profile, and sent.
  const handleQrClick = () => {
    if (qrSending) return;
    if (myQr) { setQrConfirmOpen(true); return; }
    qrFileRef.current?.click();
  };

  const confirmSendQr = async () => {
    if (!myQr) return;
    setQrConfirmOpen(false);
    setQrSending(true);
    await sendImageUrl(myQr);
    setQrSending(false);
  };

  const uploadAndSendQr = async (file: File) => {
    if (!me || qrSending) return;
    setQrSending(true);
    const res = await uploadPaymentQr(file, me);
    if (!res.ok || !res.url) { setQrSending(false); notifyError(); toast.error(res.error ?? "Couldn't upload QR"); return; }
    setMyQr(res.url);
    await sendImageUrl(res.url);
    setQrSending(false);
    toast.success("QR saved to your profile & sent");
  };

  const initials = (other?.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("");

  // Find my last message that's been read by the other (for the single "Read" indicator)
  const myMessages = msgs.filter((m) => m.sender_id === me);
  const lastMine = myMessages[myMessages.length - 1];
  const lastMineReadByOther =
    !!lastMine && !!otherLastReadAt && new Date(otherLastReadAt) >= new Date(lastMine.created_at);

  const presenceLabel = otherTyping ? "typing…" : otherOnline ? "online" : null;

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      <header className="flex items-center gap-3 border-b border-border/60 bg-background px-4 py-3" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top, 0px))' }}>
        <button onClick={() => navigate(-1)} aria-label="Go back" className="rounded-full p-2 hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="relative">
          <Avatar className="h-9 w-9 border border-primary/20 bg-gradient-gold-soft">
            {other?.avatar_url && <AvatarImage src={other.avatar_url} alt={other?.full_name ?? "Student"} />}
            <AvatarFallback className="bg-transparent text-xs font-semibold text-primary">{initials || "?"}</AvatarFallback>
          </Avatar>
          {otherOnline && (
            <span
              aria-label="Online"
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-success"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{other?.full_name ?? "Student"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {presenceLabel ? (
              <span className={otherTyping ? "text-primary" : "text-success"}>{presenceLabel}</span>
            ) : (
              task?.title
            )}
          </p>
        </div>
        {otherId && (
          <ModerationMenu
            targetUserId={otherId}
            targetUserName={other?.full_name}
            onBlocked={() => navigate("/chats", { replace: true })}
          />
        )}
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {msgs.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-10">Say hi 👋 — start the conversation.</p>
        ) : (
          msgs.map((m) => {
            const mine = m.sender_id === me;
            const isLastMine = mine && lastMine?.id === m.id;
            return (
              <MessageBubble
                key={m.id}
                m={m}
                mine={mine}
                isLastMine={isLastMine}
                seen={isLastMine && lastMineReadByOther}
                onOpenImage={setViewerUrl}
              />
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

      <form onSubmit={send} className="flex items-center gap-2 border-t border-border/60 bg-background px-3 py-2" style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}>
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
        <input
          ref={qrFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadAndSendQr(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={qrSending}
          onClick={handleQrClick}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card hover:bg-muted disabled:opacity-50"
          aria-label="Send payment QR"
        >
          {qrSending ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <QrCode className="h-5 w-5 text-primary" />}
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

      {viewerUrl && <ImageViewer url={viewerUrl} onClose={() => setViewerUrl(null)} />}

      <Dialog open={qrConfirmOpen} onOpenChange={setQrConfirmOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Send your payment QR?</DialogTitle>
          </DialogHeader>
          {myQr && (
            <img src={myQr} alt="Your payment QR" className="mx-auto h-40 w-40 rounded-xl object-cover" />
          )}
          <p className="text-sm text-muted-foreground">
            This shares your saved Google Pay / UPI QR in this chat so they can pay you.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setQrConfirmOpen(false)} className="h-11 flex-1 rounded-xl">
              No
            </Button>
            <Button onClick={confirmSendQr} disabled={qrSending} className="h-11 flex-1 rounded-xl bg-gradient-gold text-primary-foreground">
              {qrSending ? "Sending…" : "Yes, send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ChatRoom;
