import { Button } from "@/components/ui/button";
import { Wordmark, PaidSheetLogo } from "@/components/Brand";
import { LogOut, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const HomePlaceholder = ({ user, onSignOut }: { user: { email?: string | null }; onSignOut: () => void }) => {
  const handleSignOut = async () => {
    await supabase.auth.signOut().catch(() => {});
    try {
      sessionStorage.removeItem("demo_email");
      sessionStorage.removeItem("demo_profile");
    } catch {}
    onSignOut();
  };

  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
      <header className="flex items-center justify-between">
        <Wordmark className="text-2xl" />
        <button
          onClick={handleSignOut}
          className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center text-center max-w-md mx-auto">
        <PaidSheetLogo size={88} className="animate-glow-pulse rounded-3xl mb-6" />
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-gradient-gold-soft px-3 py-1 text-xs font-medium text-primary mb-4">
          <Sparkles className="h-3.5 w-3.5" />
          You're in
        </div>
        <h1 className="font-display text-4xl font-bold tracking-tight mb-3">
          Welcome to PaidSheet
        </h1>
        <p className="text-muted-foreground mb-2">
          Signed in as <span className="font-semibold text-foreground">{user.email}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          Phase 1 complete — your DTU identity is verified. Marketplace, tasks & wallet coming next.
        </p>
      </div>

      <Button
        variant="outline"
        size="lg"
        className="h-12 w-full rounded-2xl border-border bg-card"
        disabled
      >
        Browse tasks (coming soon)
      </Button>
    </div>
  );
};
