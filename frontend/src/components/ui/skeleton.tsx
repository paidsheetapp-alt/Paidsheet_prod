import { cn } from "@/lib/utils";

/** Shimmering placeholder block. Compose these to mirror a screen's real layout. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-md bg-muted/70", className)} {...props} />;
}
