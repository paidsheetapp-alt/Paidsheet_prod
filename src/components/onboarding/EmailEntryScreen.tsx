import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Wordmark } from "@/components/Brand";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DEMO_MODE, DEMO_OTP } from "@/lib/demo";

const DTU_DOMAIN = "@dtu.ac.in";

// Sends a password-reset / magic-link to any already-registered DTU email
const sendPasswordReset = async (email: string) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) toast.error(error.message);
  else toast.success("Password reset link sent — check your inbox");
};

export const EmailEntryScreen = ({
  onSent,
  onBack,
}: {
  onSent: (email: string) => void;
  onBack: () => void;
}) => {
  const [localPart, setLocalPart] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const fullEmail = localPart.trim().toLowerCase().replace(DTU_DOMAIN, "") + DTU_DOMAIN;
  const isValid = /^[a-z0-9._%+-]+$/i.test(localPart.trim()) && localPart.trim().length >= 2;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || loading) return;
    setLoading(true);
    try {
      if (DEMO_MODE) {
        toast.success(`Demo mode: use code ${DEMO_OTP}`);
        onSent(fullEmail);
        return;
      }
      const { error } = await supabase.auth.signInWithOtp({
        email: fullEmail,
        options: { shouldCreateUser: true },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Verification code sent — check your DTU inbox");
      onSent(fullEmail);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!isValid) {
      toast.error("Enter your DTU email above first");
      return;
    }
    setResetLoading(true);
    await sendPasswordReset(fullEmail);
    setResetLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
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
          <h1 className="font-display text-4xl font-bold tracking-tight">Enter your DTU email</h1>
          <p className="text-muted-foreground">
            We'll send you a 6-digit code to verify you're a real Delhi Technological University student.
          </p>
        </div>

        <div className="space-y-2 animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
          <label htmlFor="email" className="text-sm font-medium">Your DTU email</label>
          <div className="flex items-stretch overflow-hidden rounded-2xl border border-input bg-input transition-all focus-within:border-primary focus-within:shadow-gold">
            <div className="flex items-center pl-4 text-muted-foreground">
              <Mail className="h-5 w-5" />
            </div>
            <Input
              id="email"
              autoFocus
              autoComplete="email"
              inputMode="email"
              value={localPart}
              onChange={(e) => setLocalPart(e.target.value.replace(/\s/g, ""))}
              placeholder="rollnumber"
              className="h-14 flex-1 border-0 bg-transparent text-base focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <div className="flex items-center pr-4 text-sm font-medium text-primary">{DTU_DOMAIN}</div>
          </div>
          <p className="pl-1 text-xs text-muted-foreground">
            Only emails ending in <span className="font-semibold text-primary">@dtu.ac.in</span> are accepted.
          </p>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            disabled={resetLoading}
            onClick={handleForgotPassword}
            className="text-xs text-muted-foreground hover:text-primary hover:underline disabled:opacity-50"
          >
            {resetLoading ? "Sending reset link…" : "Having trouble? Send password reset link instead"}
          </button>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={!isValid || loading}
        className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95 disabled:opacity-40"
      >
        {loading ? "Sending..." : "Send verification code"}
      </Button>
    </form>
  );
};
