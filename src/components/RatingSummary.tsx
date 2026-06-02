import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Star } from "lucide-react";

type Rating = { stars: number; comment: string | null; created_at: string; rater_id: string };

export const RatingSummary = ({ userId, showList = false }: { userId: string; showList?: boolean }) => {
  const [ratings, setRatings] = useState<Rating[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await (supabase as any)
        .from("ratings")
        .select("stars, comment, created_at, rater_id")
        .eq("ratee_id", userId)
        .order("created_at", { ascending: false });
      if (!active) return;
      const list = (data ?? []) as Rating[];
      setRatings(list);
      if (showList && list.length) {
        const ids = Array.from(new Set(list.map((r) => r.rater_id)));
        const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
        const m: Record<string, string> = {};
        profs?.forEach((p: any) => { m[p.id] = p.full_name ?? "Student"; });
        if (active) setNames(m);
      }
    })();
    return () => { active = false; };
  }, [userId, showList]);

  if (!ratings) return null;
  const count = ratings.length;
  const avg = count ? ratings.reduce((s, r) => s + r.stars, 0) / count : 0;

  return (
    <div>
      <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-gold-soft px-3 py-1 text-sm font-semibold text-primary">
        <Star className="h-3.5 w-3.5 fill-primary" />
        {count ? avg.toFixed(1) : "—"}
        <span className="text-xs font-normal text-muted-foreground">({count})</span>
      </div>
      {showList && count > 0 && (
        <ul className="mt-3 space-y-2">
          {ratings.slice(0, 10).map((r, i) => (
            <li key={i} className="rounded-xl border border-border bg-card p-3 text-left">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium">{names[r.rater_id] ?? "Student"}</p>
                <div className="flex">
                  {Array.from({ length: 5 }).map((_, k) => (
                    <Star key={k} className={`h-3 w-3 ${k < r.stars ? "fill-primary text-primary" : "text-muted-foreground"}`} />
                  ))}
                </div>
              </div>
              {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
