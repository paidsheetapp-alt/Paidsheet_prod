import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentUser } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Check, Coins, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { RatingDialog } from "@/components/RatingDialog";
import { ModerationMenu } from "@/components/ModerationMenu";
import { CheckCircle2, Star } from "lucide-react";
import { HUSTLER_LABEL } from "@/lib/roles";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadError } from "@/components/ui/query-state";
import { tapMedium, notifySuccess, notifyError } from "@/lib/haptics";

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
  doer?: { full_name: string | null; branch: string | null; year: string | null; avatar_url: string | null };
};

type DoerRating = { avg: number; count: number };

type TaskDetailData = {
  me: string | null;
  task: Task | null;
  bids: Bid[];
  ratings: RatingRow[];
  counterpart: { id: string; full_name: string | null } | null;
  doerRatings: Record<string, DoerRating>;
};

async function fetchTaskDetail(id: string): Promise<TaskDetailData> {
  const user = await currentUser();
  const me = user?.id ?? null;
  const { data: t, error } = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!t) return { me, task: null, bids: [], ratings: [], counterpart: null, doerRatings: {} };

  const [{ data: bs }, { data: rts }] = await Promise.all([
    supabase.from("bids").select("*").eq("task_id", id).order("created_at", { ascending: false }),
    (supabase as any).from("ratings").select("rater_id, ratee_id, stars").eq("task_id", id),
  ]);
  const list = (bs ?? []) as Bid[];
  const doerRatings: Record<string, DoerRating> = {};
  if (list.length) {
    const ids = Array.from(new Set(list.map((b) => b.doer_id)));
    const [{ data: profs }, { data: allRatings }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, branch, year, avatar_url")
        .in("id", ids),
      // Every rating each bidder has ever received — so the asker sees a
      // trustworthy average (mean of all ratings to date), not a per-task view.
      (supabase as any).from("ratings").select("ratee_id, stars").in("ratee_id", ids),
    ]);
    const map = new Map(profs?.map((p) => [p.id, p]));
    list.forEach((b) => (b.doer = map.get(b.doer_id) as any));

    const acc: Record<string, { sum: number; count: number }> = {};
    ((allRatings ?? []) as { ratee_id: string; stars: number }[]).forEach((r) => {
      const a = (acc[r.ratee_id] ??= { sum: 0, count: 0 });
      a.sum += r.stars;
      a.count += 1;
    });
    Object.entries(acc).forEach(([uid, a]) => {
      doerRatings[uid] = { avg: a.sum / a.count, count: a.count };
    });
  }

  let counterpart: TaskDetailData["counterpart"] = null;
  const accepted = list.find((b) => b.status === "accepted");
  if (accepted) {
    const otherId = me === (t as Task).asker_id ? accepted.doer_id : (t as Task).asker_id;
    const { data: cp } = await supabase.from("profiles").select("id, full_name").eq("id", otherId).maybeSingle();
    counterpart = cp as any;
  }
  return { me, task: t as Task, bids: list, ratings: (rts ?? []) as RatingRow[], counterpart, doerRatings };
}

const TaskDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["task", id],
    queryFn: () => fetchTaskDetail(id!),
    enabled: !!id,
  });

  const userId = data?.me ?? null;
  const task = data?.task ?? null;
  const bids = data?.bids ?? [];
  const ratings = data?.ratings ?? [];
  const counterpart = data?.counterpart ?? null;
  const doerRatings = data?.doerRatings ?? {};

  const [bidAmount, setBidAmount] = useState("");
  const [bidMsg, setBidMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["task", id] });

  useEffect(() => {
    if (!id) return;
    const debounced = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(invalidate, 300);
    };
    const ch = supabase
      .channel(`task-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bids", filter: `task_id=eq.${id}` }, debounced)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `id=eq.${id}` }, debounced)
      .subscribe();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(ch);
    };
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
    tapMedium();
    setSubmitting(true);
    const { error } = await supabase.from("bids").insert({
      task_id: task.id,
      doer_id: userId!,
      amount: amt,
      message: bidMsg.trim() || null,
    });
    setSubmitting(false);
    if (error) { notifyError(); toast.error(error.message); return; }
    notifySuccess();
    toast.success("Bid placed!");
    setBidAmount(""); setBidMsg("");
    invalidate();
  };

  const acceptBid = async (bidId: string) => {
    setAccepting(bidId);
    const { data: convId, error } = await supabase.rpc("accept_bid", { _bid_id: bidId });
    setAccepting(null);
    if (error) { notifyError(); toast.error(error.message); return; }
    notifySuccess();
    toast.success("Bid accepted! Chat opened.");
    if (convId) navigate(`/chat/${convId}`);
  };

  const openChatForBid = async (bidId: string) => {
    const { data: conv } = await supabase.from("conversations").select("id").eq("bid_id", bidId).maybeSingle();
    if (conv) navigate(`/chat/${conv.id}`);
  };

  const doMarkComplete = async () => {
    if (!task) return;
    setConfirmComplete(false);
    setCompleting(true);
    const { error } = await (supabase as any).rpc("mark_task_complete", { _task_id: task.id });
    setCompleting(false);
    if (error) { notifyError(); toast.error(error.message); return; }
    notifySuccess();
    toast.success("Task marked complete!");
    setRateOpen(true);
    invalidate();
  };

  if (isLoading) {
    return (
      <div className="px-5 pt-4">
        <Skeleton className="mb-4 h-9 w-9 rounded-full" />
        <div className="rounded-2xl border border-border bg-card p-5">
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-1.5 h-4 w-2/3" />
          <Skeleton className="mt-3 h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="mt-6 h-5 w-24" />
        <Skeleton className="mt-3 h-20 w-full rounded-2xl" />
      </div>
    );
  }
  if (isError) return <div className="px-5 pt-10"><LoadError onRetry={() => refetch()} /></div>;
  if (!task) return <p className="px-5 pt-10 text-center text-sm text-muted-foreground">Task not found.</p>;

  const myRating = ratings.find((r) => r.rater_id === userId);
  const canRate = task.status === "completed" && counterpart && !myRating && (isAsker || bids.some((b) => b.status === "accepted" && b.doer_id === userId));

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <header className="mb-4 flex items-center gap-2">
        <button onClick={() => navigate(-1)} aria-label="Go back" className="rounded-full p-2 hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1" />
        {!isAsker && userId && (
          <ModerationMenu
            targetUserId={task.asker_id}
            reportTarget={{ type: "task", id: task.id }}
            onBlocked={() => navigate("/browse", { replace: true })}
          />
        )}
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
          <span className={`inline-block rounded-full px-2 py-0.5 font-medium capitalize ${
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
          onClick={() => setConfirmComplete(true)}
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
          onSubmitted={invalidate}
        />
      )}

      {!isAsker && task.status === "open" && !myBid && (
        <form onSubmit={placeBid} className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Place your bid</h2>
          <Input
            type="number"
            min={Number(task.base_amount)}
            step={1}
            placeholder={`Bid ₹${Number(task.base_amount).toFixed(0)} or more`}
            value={bidAmount}
            onChange={(e) => setBidAmount(e.target.value)}
            className="h-11 rounded-xl border-input bg-input"
          />
          <Textarea
            value={bidMsg}
            onChange={(e) => setBidMsg(e.target.value)}
            placeholder={`Optional message to the ${HUSTLER_LABEL.split(" ")[0]}…`}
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
          <p className="text-muted-foreground capitalize">Status: {myBid.status}</p>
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
              const name = b.doer?.full_name ?? "Student";
              const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
              const rating = doerRatings[b.doer_id];
              return (
                <li key={b.id} className={`rounded-2xl border p-3 ${b.status === "accepted" ? "border-success/40 bg-success/5" : "border-border bg-card"}`}>
                  <div className="flex items-start gap-3">
                    <Avatar className="h-9 w-9 bg-gradient-gold-soft border border-primary/30">
                      {b.doer?.avatar_url && <AvatarImage src={b.doer.avatar_url} alt={name} />}
                      <AvatarFallback className="bg-transparent text-xs font-semibold text-primary">
                        {initials || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-medium">{name}</p>
                        <span className="font-semibold text-primary">₹{Number(b.amount).toFixed(0)}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-gold-soft px-2 py-0.5 text-xs font-semibold text-primary">
                          <Star className={`h-3 w-3 ${rating ? "fill-primary" : ""}`} />
                          {rating ? rating.avg.toFixed(1) : "New"}
                          {rating && <span className="font-normal text-muted-foreground">({rating.count})</span>}
                        </span>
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

      <Dialog open={confirmComplete} onOpenChange={setConfirmComplete}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Mark this task as completed?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You'll be asked to rate the {HUSTLER_LABEL.split(" ")[0]} next. This can't be undone.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmComplete(false)} className="h-11 flex-1 rounded-xl">
              Cancel
            </Button>
            <Button onClick={doMarkComplete} className="h-11 flex-1 rounded-xl bg-gradient-gold text-primary-foreground">
              Mark complete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TaskDetail;
