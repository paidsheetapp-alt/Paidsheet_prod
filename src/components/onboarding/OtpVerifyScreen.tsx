import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ArrowLeft, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DEMO_MODE, DEMO_OTP } from "@/lib/demo";

export const OtpVerifyScreen = ({
  email,
  onVerified,
  onBack,
}: {
  email: string;
  onVerified: () => void;
  onBack: () => void;
}) => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(45);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  const verify = async (token: string) => {
    setLoading(true);
    try {
      if (DEMO_MODE) {
        if (token !== DEMO_OTP) {
          toast.error(`Demo code is ${DEMO_OTP}`);
          setCode("");
          return;
        }
        try {
          sessionStorage.setItem("demo_email", email);
        } catch {}
        toast.success("Verified! (demo)");
        onVerified();
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
      if (error) {
        toast.error(error.message || "Invalid code");
        setCode("");
        return;
      }
      toast.success("Verified!");
      onVerified();
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (v: string) => {
    setCode(v);
    if (v.length === 6) verify(v);
  };

  const resend = async () => {
    if (DEMO_MODE) {
      toast.success(`Demo code: ${DEMO_OTP}`);
      setResendIn(45);
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Code resent");
      setResendIn(45);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
      <header className="flex items-center">
        <button onClick={onBack} className="rounded-full p-2 hover:bg-muted" aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>

      <div className="flex flex-1 flex-col justify-center max-w-md mx-auto w-full">
        <div className="mb-10 space-y-4 animate-fade-in-up">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-gold-soft border border-primary/20">
            <KeyRound className="h-7 w-7 text-primary" />
          </div>
          <h1 className="font-display text-4xl font-bold tracking-tight">Enter code</h1>
          <p className="text-muted-foreground">
            We sent a 6-digit code to <span className="font-semibold text-foreground">{email}</span>. Check your inbox.
          </p>
        </div>

        <div className="flex justify-center animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
          <InputOTP maxLength={6} value={code} onChange={handleChange} disabled={loading} autoFocus>
            <InputOTPGroup className="gap-2">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <InputOTPSlot
                  key={idx}
                  index={idx}
                  className="h-14 w-12 rounded-xl border-input bg-input text-xl font-semibold first:rounded-xl last:rounded-xl border"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        <div className="mt-8 text-center text-sm text-muted-foreground">
          {resendIn > 0 ? (
            <>Resend code in <span className="font-medium text-foreground">{resendIn}s</span></>
          ) : (
            <button onClick={resend} className="font-semibold text-primary hover:underline">
              Resend code
            </button>
          )}
        </div>
      </div>

      <Button
        size="lg"
        disabled={code.length !== 6 || loading}
        onClick={() => verify(code)}
        className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95 disabled:opacity-40"
      >
        {loading ? "Verifying..." : "Verify & continue"}
      </Button>
    </div>
  );
};
