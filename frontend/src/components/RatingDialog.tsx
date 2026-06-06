import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
  rateeName?: string | null;
  onSubmitted?: () => void;
};

export const RatingDialog = ({ open, onOpenChange, taskId, rateeName, onSubmitted }: Props) => {
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (stars < 1) { toast.error("Pick a star rating"); return; }
    setSubmitting(true);
    const { error } = await (supabase as any).rpc("submit_rating", {
      _task_id: taskId, _stars: stars, _comment: comment,
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Rating submitted — thanks!");
    onOpenChange(false);
    setStars(0); setComment("");
    onSubmitted?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Rate {rateeName ?? "the other person"}</DialogTitle>
        </DialogHeader>
        <div className="flex justify-center gap-1 py-3">
          {[1, 2, 3, 4, 5].map((n) => {
            const filled = (hover || stars) >= n;
            return (
              <button
                key={n}
                type="button"
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                onClick={() => setStars(n)}
                className="p-1 transition-transform hover:scale-110"
                aria-label={`${n} stars`}
              >
                <Star className={`h-9 w-9 ${filled ? "fill-primary text-primary" : "text-muted-foreground"}`} />
              </button>
            );
          })}
        </div>
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Share a quick note (optional)…"
          maxLength={300}
          className="min-h-[80px] rounded-xl border-input bg-input resize-none"
        />
        <Button
          onClick={submit}
          disabled={submitting || stars < 1}
          className="h-11 w-full rounded-xl bg-gradient-gold text-primary-foreground shadow-gold disabled:opacity-40"
        >
          {submitting ? "Submitting…" : "Submit rating"}
        </Button>
      </DialogContent>
    </Dialog>
  );
};
