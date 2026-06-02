import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { SplashScreen } from "@/components/onboarding/SplashScreen";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { EmailEntryScreen } from "@/components/onboarding/EmailEntryScreen";
import { OtpVerifyScreen } from "@/components/onboarding/OtpVerifyScreen";
import { ProfileSetupScreen } from "@/components/onboarding/ProfileSetupScreen";
import { DEMO_MODE } from "@/lib/demo";

type Step = "splash" | "welcome" | "email" | "otp" | "profile";

const Index = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("splash");
  const [session, setSession] = useState<Session | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      // After OTP verification Supabase fires SIGNED_IN — route immediately
      if (s && (step === "otp" || step === "email")) {
        routeAfterAuth(s);
      }
    });
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const routeAfterAuth = async (s: Session) => {
    const { data } = await supabase
      .from("profiles")
      .select("full_name, year, branch, role")
      .eq("id", s.user.id)
      .maybeSingle();
    if (!data?.full_name || !data?.year || !data?.branch || !data?.role) {
      setPendingEmail(s.user.email ?? "");
      setStep("profile");
    } else {
      navigate(data.role === "doer" ? "/browse" : "/my-tasks", { replace: true });
    }
  };

  const handleSplashDone = async () => {
    if (DEMO_MODE) {
      const demoProfile = sessionStorage.getItem("demo_profile");
      const demoEmail = sessionStorage.getItem("demo_email");
      if (demoProfile && demoEmail) {
        const p = JSON.parse(demoProfile);
        navigate(p.role === "doer" ? "/browse" : "/my-tasks", { replace: true });
        return;
      }
    }
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      await routeAfterAuth(data.session);
    } else {
      setStep("welcome");
    }
  };

  const goAfterDemoProfile = () => {
    const demoProfile = sessionStorage.getItem("demo_profile");
    if (!demoProfile) return;
    const p = JSON.parse(demoProfile);
    navigate(p.role === "doer" ? "/browse" : "/my-tasks", { replace: true });
  };

  if (step === "splash") return <SplashScreen onDone={handleSplashDone} />;
  if (step === "welcome") return <WelcomeCarousel onContinue={() => setStep("email")} />;
  if (step === "email") {
    return (
      <EmailEntryScreen
        onSent={(email) => {
          setPendingEmail(email);
          if (DEMO_MODE) {
            setStep("otp");
            return;
          }
          setStep("otp");
        }}
        onBack={() => setStep("welcome")}
      />
    );
  }
  if (step === "otp") {
    return (
      <OtpVerifyScreen
        email={pendingEmail}
        onVerified={async () => {
          if (DEMO_MODE) {
            setStep("profile");
            return;
          }
          const { data } = await supabase.auth.getSession();
          if (data.session) await routeAfterAuth(data.session);
          else setStep("profile");
        }}
        onBack={() => setStep("email")}
      />
    );
  }
  if (step === "profile") {
    return (
      <ProfileSetupScreen
        email={pendingEmail || session?.user.email || ""}
        onComplete={async () => {
          if (DEMO_MODE) { goAfterDemoProfile(); return; }
          const { data } = await supabase.auth.getSession();
          if (data.session) await routeAfterAuth(data.session);
        }}
      />
    );
  }
  return null;
};

export default Index;
