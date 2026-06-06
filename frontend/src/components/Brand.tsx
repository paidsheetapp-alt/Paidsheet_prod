import logo from "@/assets/logo.png";
import { cn } from "@/lib/utils";

export const PaidSheetLogo = ({ className, size = 64 }: { className?: string; size?: number }) => (
  <div className={cn("relative flex items-center justify-center", className)} style={{ width: size, height: size }}>
    <div className="absolute inset-0 rounded-3xl bg-gradient-gold opacity-20 blur-2xl" />
    <div className="relative flex h-full w-full items-center justify-center rounded-3xl bg-gradient-gold shadow-gold">
      <img src={logo} alt="PaidSheet" width={size} height={size} className="h-[70%] w-[70%] object-contain" />
    </div>
  </div>
);

export const Wordmark = ({ className }: { className?: string }) => (
  <h1 className={cn("font-display text-4xl font-bold tracking-tight", className)}>
    <span className="text-foreground">Paid</span>
    <span className="text-gradient-gold">Sheet</span>
  </h1>
);
