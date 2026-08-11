import { useEffect, useState } from "react";
import { PaidSheetLogo, Wordmark } from "@/components/Brand";

export const SplashScreen = ({ onDone }: { onDone: () => void }) => {
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    // Keep the splash snappy: a short branded beat, not a forced multi-second
    // wait. The auth/token check runs in parallel (see Index) so routing happens
    // as soon as both this animation and that check are done.
    const t1 = setTimeout(() => setPhase(1), 200);
    const t2 = setTimeout(() => setPhase(2), 500);
    const t3 = setTimeout(onDone, 800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-6">
        <div className={phase >= 0 ? "animate-float-up" : "opacity-0"}>
          <div className="animate-glow-pulse rounded-3xl">
            <PaidSheetLogo size={96} />
          </div>
        </div>
        <div className={phase >= 1 ? "animate-fade-in-up" : "opacity-0"}>
          <Wordmark className="text-5xl" />
        </div>
        <div className={phase >= 1 ? "animate-fade-in" : "opacity-0"} style={{ animationDelay: "0.2s" }}>
          <p className="text-sm tracking-[0.3em] text-muted-foreground uppercase">DTU exclusive</p>
        </div>
      </div>
      <div className={"absolute bottom-16 " + (phase >= 2 ? "animate-fade-in" : "opacity-0")}>
        <div className="h-1 w-32 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-gold" />
        </div>
      </div>
    </div>
  );
};
