import { useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { tapLight } from "@/lib/haptics";

/**
 * Native-style pull-to-refresh for window-scrolled pages. Engages only when the
 * page is scrolled to the very top and the gesture is a downward drag, so it
 * never fights normal scrolling. Calls `onRefresh` (awaited) once pulled past
 * the threshold; shows a spinner until it settles.
 */
const THRESHOLD = 72; // px pull distance that triggers a refresh
const MAX_PULL = 110; // px cap so the header doesn't stretch forever

export const PullToRefresh = ({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<unknown> | void;
  children: ReactNode;
}) => {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const armed = useRef(false); // gesture began at the top → eligible to pull
  const passedRef = useRef(false); // crossed threshold (for a single haptic tick)

  const onTouchStart = (e: React.TouchEvent) => {
    if (refreshing) return;
    // Only arm when the page is at the top; otherwise this is a normal scroll.
    armed.current = window.scrollY <= 0;
    startY.current = e.touches[0].clientY;
    passedRef.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!armed.current || startY.current === null || refreshing) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy <= 0) { setPull(0); return; }
    // Rubber-band resistance so the pull feels weighty near the cap.
    const dist = Math.min(MAX_PULL, dy * 0.5);
    setPull(dist);
    if (!passedRef.current && dist >= THRESHOLD) { passedRef.current = true; tapLight(); }
  };

  const onTouchEnd = async () => {
    if (!armed.current) return;
    armed.current = false;
    startY.current = null;
    if (pull >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPull(THRESHOLD); // hold at the spinner rest position while loading
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPull(0);
      }
    } else {
      setPull(0);
    }
  };

  const active = pull > 0 || refreshing;
  const progress = Math.min(1, pull / THRESHOLD);

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {/* Spinner sits in the space opened up by the pull. */}
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{
          height: active ? pull : 0,
          transition: startY.current === null ? "height 0.25s ease" : "none",
        }}
      >
        <Loader2
          className="h-5 w-5 text-primary"
          style={{
            opacity: progress,
            transform: refreshing ? undefined : `rotate(${pull * 3}deg)`,
            animation: refreshing ? "spin 1s linear infinite" : undefined,
          }}
        />
      </div>
      <div
        style={{
          transform: active ? `translateY(${Math.max(0, pull - (refreshing ? THRESHOLD : 0))}px)` : undefined,
          transition: startY.current === null ? "transform 0.25s ease" : "none",
        }}
      >
        {children}
      </div>
    </div>
  );
};
