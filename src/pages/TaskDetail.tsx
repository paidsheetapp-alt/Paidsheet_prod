import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ArrowLeft, Check, Coins, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, subscribe, DEMO_USER_ID } from "@/lib/demoStore";
import { RatingDialog } from "@/components/RatingDialog";
import { CheckCircle2, Star } from "lucide-react";

type Task = {
  id: string;
  asker_id: string;
  title: string;
  description: string | null;
  base_amount: number;
  status: string;
  accepted_bid_id: string | null;
  completed_at?: string | null;
};

type RatingRow = { rater_id: string; ratee_id: string; stars: number };

type Bid = {
  id: string;
  task_id: string;
  doer_id: string;
  amount: number;
  message: string | null;
  status: string;
  created_at: string;
  doer?: { full_name: string | null; branch: string | null; year: string | null };
};

const TaskDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [bidAmount, setBidAmount] = useState("");
  const [bidMsg, setBidMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [ratings, setRatings] = useState<RatingRow[]>([]);
  const [rateOpen, setRateOpen] = useState(false);
  const [counterpart, setCounterpart] = useState<{ id: string; full_name: string | null } | null>(null);

  const refresh = async () => {
    if (!id) return;
    if (DEMO_MODE) {
      setUserId(DEMO_USER_ID);
      const t = demoStore.getTask(id);
      if (!t) { setLoading(false); return; }
      setTask(t as Task);
      const list = demoStore.listBidsForTask(id) as unknown as Bid[];
      const profs = demoStore.getProfiles(Array.from(new Set(list.map((b) => b.doer_id))));
      const map = new Map(profs.map((p) => [p.id, p]));
      list.forEach((b) => (b.doer = map.get(b.doer_id) as any));
      setBids(list);
      setLoading(false);
      return;
    }
    const { data: t } = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
    if (!t) { setLoading(false); return; }
    setTask(t as Task);
    const { data: bs } = await supabase
      .from("bids")
      .select("*")
      .eq("task_id", id)
      .order("created_at", { ascending: false });
    const list = (bs ?? []) as Bid[];
    if (list.length) {
      const ids = Array.from(new Set(list.map((b) => b.doer_id)));
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, branch, year")
        .in("id", ids);
      const map = new Map(profs?.map((p) => [p.id, p]));
      list.forEach((b) => (b.doer = map.get(b.doer_id) as any));
    }
    setBids(list);

    // Load ratings + counterpart for this task (non-demo)
    const { data: rts } = await (supabase as any)
      .from("ratings")
      .select("rater_id, ratee_id, stars")
      .eq("task_id", id);
    setRatings((rts ?? []) as RatingRow[]);

    const accepted = list.find((b) => b.status === "accepted");
    if (accepted) {
      const { data: { user } } = await supabase.auth.getUser();
      const meId = user?.id;
      const otherId = meId === (t as Task).asker_id ? accepted.doer_id : (t as Task).asker_id;
      const { data: cp } = await supabase
        .from("profiles").select("id, full_name").eq("id", otherId).maybeSingle();
      setCounterpart(cp as any);
    }
    setLoading(false);
  };

  useEffect(() => {
    const init = async () => {
      if (!DEMO_MODE) {
        const { data: { user } } = await supabase.auth.getUser();
        setUserId(user?.id ?? null);
      }
      await refresh();
    };
    init();
    if (DEMO_MODE) return subscribe(refresh);
    const ch = supabase
      .channel(`task-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bids", filter: `task_id=eq.${id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `id=eq.${id}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const isAsker = task?.asker_id === userId;
  const myBid = bids.find((b) => b.doer_id === userId);

  const placeBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || submitting) return;
    const amt = Number(bidAmount);
    if (Number.isNaN(amt) || amt < Number(task.base_amount)) {
      toast.error(`Bid must be at least ₹${Number(task.base_amount).toFixed(0)}`);
      return;
    }
    setSubmitting(true);
    if (DEMO_MODE) {
      const res = demoStore.placeBid({ task_id: task.id, amount: amt, message: bidMsg.trim() || null });
      setSubmitting(false);
      if (!res.ok) { toast.error(res.error!); return; }
      toast.success("Bid placed! Asker will respond soon…");
      setBidAmount(""); setBidMsg("");
      return;
    }
    const { error } = await supabase.from("bids").insert({
      task_id: task.id,
      doer_id: userId!,
      amount: amt,
      message: bidMsg.trim() || null,
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Bid placed!");
    setBidAmount(""); setBidMsg("");
    refresh();
  };

  const acceptBid = async (bidId: string) => {
    setAccepting(bidId);
    if (DEMO_MODE) {
      const res = demoStore.acceptBid(bidId);
      setAccepting(null);
      if (!res.ok) { toast.error(res.error!); return; }
      toast.success("Bid accepted! Chat opened.");
      if (res.conversationId) navigate(`/chat/${res.conversationId}`);
      return;
    }
    const { data, error } = await supabase.rpc("accept_bid", { _bid_id: bidId });
    setAccepting(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Bid accepted! Chat opened.");
    if (data) navigate(`/chat/${data}`);
  };

  const openChatForBid = async (bidId: string) => {
    if (DEMO_MODE) {
      const conv = demoStore.listMyConversations().find((c) => c.bid_id === bidId);
      if (conv) navigate(`/chat/${conv.id}`);
      return;
    }
    const { data } = await supabase.from("conversations").select("id").eq("bid_id", bidId).maybeSingle();
    if (data) navigate(`/chat/${data.id}`);
  };

  const markComplete = async () => {
    if (!task || DEMO_MODE) {
      if (DEMO_MODE) toast.info("Available in live mode");
      return;
    }
    if (!window.confirm("Mark this task as completed? You'll be asked to rate the doer next.")) return;
    setCompleting(true);
    const { error } = await (supabase as any).rpc("mark_task_complete", { _task_id: task.id });
    setCompleting(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Task marked complete!");
    setRateOpen(true);
    refresh();
  };

  if (loading) return <p className="px-5 pt-10 text-center text-sm text-muted-foreground">Loading…</p>;
  if (!task) return <p className="px-5 pt-10 text-center text-sm text-muted-foreground">Task not found.</p>;

  const myRating = ratings.find((r) => r.rater_id === userId);
  const canRate = task.status === "completed" && counterpart && !myRating && (isAsker || bids.some((b) => b.status === "accepted" && b.doer_id === userId));

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <header className="mb-4 flex items-center gap-2">
        <button onClick={() => navigate(-1)} className="rounded-full p-2 hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight">{task.title}</h1>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-gold-soft px-3 py-1 text-sm font-semibold text-primary">
            <Coins className="h-3.5 w-3.5" /> ₹{Number(task.base_amount).toFixed(0)}
          </span>
        </div>
        {task.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{task.description}</p>}
        <div className="mt-3 text-xs">
          <span className={`inline-block rounded-full px-2 py-0.5 font-medium ${
            task.status === "open" ? "bg-primary/15 text-primary" :
            task.status === "assigned" ? "bg-success/15 text-success" :
            task.status === "completed" ? "bg-primary/15 text-primary" :
            "bg-muted text-muted-foreground"
          }`}>
            {task.status}
          </span>
        </div>
      </div>

      {isAsker && task.status === "assigned" && (
        <Button
          onClick={markComplete}
          disabled={completing}
          className="mt-4 h-11 w-full rounded-xl bg-gradient-gold text-primary-foreground shadow-gold disabled:opacity-40"
        >
          <CheckCircle2 className="h-4 w-4" /> {completing ? "Marking…" : "Mark as completed"}
        </Button>
      )}

      {task.status === "completed" && (
        <div className="mt-4 rounded-2xl border border-primary/30 bg-gradient-gold-soft p-4 text-sm">
          {canRate ? (
            <>
              <p className="font-semibold text-primary">Rate {counterpart?.full_name ?? "the other person"}</p>
              <p className="mt-1 text-muted-foreground">Help others know what to expect — leave a quick rating.</p>
              <Button
                size="sm"
                onClick={() => setRateOpen(true)}
                className="mt-3 h-9 rounded-lg bg-gradient-gold text-primary-foreground"
              >
                <Star className="h-4 w-4" /> Leave rating
              </Button>
            </>
          ) : myRating ? (
            <p className="font-medium text-primary">You rated {myRating.stars}★ — thanks!</p>
          ) : (
            <p className="text-muted-foreground">Task completed.</p>
          )}
        </div>
      )}

      {counterpart && (
        <RatingDialog
          open={rateOpen}
          onOpenChange={setRateOpen}
          taskId={task.id}
          rateeName={counterpart.full_name}
          onSubmitted={refresh}
        />
      )}

      {!isAsker && task.status === "open" && !myBid && (
        <form onSubmit={placeBid} className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Place your bid</h2>
          <Input
            type="number"
            min={Number(task.base_amount)}
            step={1}
            placeholder={`Min ₹${Number(task.base_amount).toFixed(0)}`}
            value={bidAmount}
            onChange={(e) => setBidAmount(e.target.value)}
            className="h-11 rounded-xl border-input bg-input"
          />
          <Textarea
            value={bidMsg}
            onChange={(e) => setBidMsg(e.target.value)}
            placeholder="Optional message to the asker…"
            maxLength={300}
            className="min-h-[72px] rounded-xl border-input bg-input resize-none"
          />
          <Button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl bg-gradient-gold text-primary-foreground shadow-gold"
          >
            {submitting ? "Placing…" : "Place bid"}
          </Button>
        </form>
      )}

      {!isAsker && myBid && (
        <div className="mt-6 rounded-2xl border border-primary/30 bg-gradient-gold-soft p-4 text-sm">
          <p className="font-semibold text-primary">Your bid: ₹{Number(myBid.amount).toFixed(0)}</p>
          <p className="text-muted-foreground">Status: {myBid.status}</p>
          {myBid.status === "accepted" && (
            <Button
              size="sm"
              onClick={() => openChatForBid(myBid.id)}
              className="mt-2 h-9 rounded-lg bg-gradient-gold text-primary-foreground"
            >
              <MessageCircle className="h-4 w-4" /> Open chat
            </Button>
          )}
        </div>
      )}

      <section className="mt-6">
        <h2 className="mb-3 font-semibold">{isAsker ? `Bids (${bids.length})` : "Other bids"}</h2>
        {bids.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No bids yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {bids.map((b) => {
              const initials = (b.doer?.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("");
              return (
                <li key={b.id} className={`rounded-2xl border p-3 ${b.status === "accepted" ? "border-success/40 bg-success/5" : "border-border bg-card"}`}>
                  <div className="flex items-start gap-3">
                    <Avatar className="h-9 w-9 bg-gradient-gold-soft border border-primary/30">
                      <AvatarFallback className="bg-transparent text-xs font-semibold text-primary">
                        {initials || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-medium">{b.doer?.full_name ?? "Student"}</p>
                        <span className="font-semibold text-primary">₹{Number(b.amount).toFixed(0)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {b.doer?.year ?? ""}{b.doer?.year && b.doer?.branch ? " · " : ""}{b.doer?.branch ?? ""}
                      </p>
                      {b.message && <p className="mt-1 text-sm">{b.message}</p>}
                      {isAsker && task.status === "open" && (
                        <Button
                          size="sm"
                          disabled={accepting === b.id}
                          onClick={() => acceptBid(b.id)}
                          className="mt-2 h-9 rounded-lg bg-gradient-gold text-primary-foreground"
                        >
                          <Check className="h-4 w-4" /> {accepting === b.id ? "Accepting…" : "Accept bid"}
                        </Button>
                      )}
                      {b.status === "accepted" && isAsker && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openChatForBid(b.id)}
                          className="mt-2 h-9 rounded-lg"
                        >
                          <MessageCircle className="h-4 w-4" /> Open chat
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default TaskDetail;
