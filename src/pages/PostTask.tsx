import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Coins } from "lucide-react";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore } from "@/lib/demoStore";
import { CATEGORIES, type CategoryId } from "@/lib/categories";

const PostTask = () => {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<CategoryId>("academics");
  const [loading, setLoading] = useState(false);

  const isValid = title.trim().length >= 4 && Number(amount) >= 0 && amount !== "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || loading) return;
    setLoading(true);
    try {
      if (DEMO_MODE) {
        const t = demoStore.createTask({
          title: title.trim(),
          description: description.trim() || null,
          base_amount: Number(amount),
        });
        toast.success("Task posted! Bids will roll in shortly…");
        navigate(`/task/${t.id}`, { replace: true });
        return;
      }
      const user = await fetchMe();
      if (!user) {
        toast.error("Not authenticated");
        return;
      }
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          asker_id: user.id,
          title: title.trim(),
          description: description.trim() || null,
          base_amount: Number(amount),
          category,
        })
        .select("id")
        .single();
      if (error) {
        console.error("Task insert error:", error);
        toast.error(`Failed to post task: ${error.message || error.code || "Unknown error"}`);
        return;
      }
      if (!data) {
        toast.error("Task posted but could not retrieve ID");
        return;
      }
      toast.success("Task posted!");
      navigate(`/task/${data.id}`, { replace: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="px-5 pt-4 animate-fade-in">
      <header className="mb-4 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} className="rounded-full p-2 hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-2xl font-bold tracking-tight">Post a task</h1>
      </header>

      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">Title</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Need help with DSA assignment"
            maxLength={100}
            className="h-12 rounded-xl border-input bg-input"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Description <span className="text-muted-foreground">(optional)</span></label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What needs to be done? Any deadlines, files, or specifics?"
            maxLength={1000}
            className="min-h-[120px] rounded-xl border-input bg-input resize-none"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Category</label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                    active
                      ? "border-primary bg-gradient-gold-soft text-primary shadow-gold"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40"
                  }`}
                >
                  <span>{c.emoji}</span>
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Base amount (₹)</label>
          <div className="relative">
            <Coins className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="100"
              className="h-12 pl-9 rounded-xl border-input bg-input"
            />
          </div>
          <p className="text-xs text-muted-foreground">Doers must bid this amount or higher.</p>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={!isValid || loading}
        className="mt-8 h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold disabled:opacity-40"
      >
        {loading ? "Posting…" : "Post task"}
      </Button>
    </form>
  );
};

export default PostTask;
