import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Wordmark } from "@/components/Brand";
import { Lock, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const ResetPassword = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Supabase parses the recovery token from the URL hash automatically.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated");
    navigate("/", { replace: true });
  };

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
      <header className="flex items-center justify-center">
        <Wordmark className="text-xl" />
      </header>

      <div className="flex flex-1 flex-col justify-center max-w-md mx-auto w-full">
        <div className="mb-8 space-y-3">
          <h1 className="font-display text-4xl font-bold tracking-tight">Set a new password</h1>
          <p className="text-muted-foreground">
            {ready
              ? "Choose a strong password for your account."
              : "Verifying your reset link..."}
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium">New password</label>
          <div className="flex items-stretch overflow-hidden rounded-2xl border border-input bg-input transition-all focus-within:border-primary focus-within:shadow-gold">
            <div className="flex items-center pl-4 text-muted-foreground">
              <Lock className="h-5 w-5" />
            </div>
            <Input
              id="password"
              type={showPw ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              disabled={!ready}
              className="h-14 flex-1 border-0 bg-transparent text-base focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="flex items-center pr-4 text-muted-foreground hover:text-foreground"
              aria-label={showPw ? "Hide password" : "Show password"}
            >
              {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={!ready || loading || password.length < 6}
        className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95 disabled:opacity-40"
      >
        {loading ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
};

export default ResetPassword;
