import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/Brand";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { lovable } from "@/integrations/lovable";
import { toast } from "sonner";

export const EmailPasswordScreen = ({
  onBack,
}: {
  onAuthed?: (email: string) => void;
  onBack: () => void;
}) => {
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
        extraParams: { hd: "dtu.ac.in", prompt: "select_account" },
      });
      if (result.error) {
        toast.error(result.error.message || "Google sign-in failed");
        setLoading(false);
        return;
      }
      if (result.redirected) return;
    } catch (e: any) {
      toast.error(e?.message || "Google sign-in failed");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
      <header className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="rounded-full p-2 hover:bg-muted" aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <Wordmark className="text-xl" />
        <div className="w-9" />
      </header>

      <div className="flex flex-1 flex-col justify-center max-w-md mx-auto w-full">
        <div className="mb-8 space-y-3 animate-fade-in-up">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-gradient-gold-soft px-3 py-1 text-xs font-medium text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            DTU students only
          </div>
          <h1 className="font-display text-4xl font-bold tracking-tight">Sign in to PaidSheet</h1>
          <p className="text-muted-foreground">
            Continue with your @dtu.ac.in Google account to get started.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <Button
          type="button"
          size="lg"
          onClick={handleGoogle}
          disabled={loading}
          className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95 disabled:opacity-40"
        >
          <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/>
          </svg>
          {loading ? "Please wait..." : "Continue with Google"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Only @dtu.ac.in Google accounts are allowed
        </p>
      </div>
    </div>
  );
};
