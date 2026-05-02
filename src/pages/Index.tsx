import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { SplashScreen } from "@/components/onboarding/SplashScreen";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { EmailEntryScreen } from "@/components/onboarding/EmailEntryScreen";
import { OtpVerifyScreen } from "@/components/onboarding/OtpVerifyScreen";
import { ProfileSetupScreen } from "@/components/onboarding/ProfileSetupScreen";
import { HomePlaceholder } from "@/components/HomePlaceholder";

type Step = "splash" | "welcome" | "email" | "otp" | "profile" | "home";

const Index = () => {
  const [step, setStep] = useState<Step>("splash");
  const [session, setSession] = useState<Session | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");
  const [bootChecked, setBootChecked] = useState(false);

  // Listen for auth changes
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s);
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setBootChecked(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // After splash + boot, route based on session + profile completeness
  useEffect(() => {
    if (step !== "splash" || !bootChecked) return;
  }, [step, bootChecked]);

  const handleSplashDone = async () => {
    if (!session) {
      setStep("welcome");
      return;
    }
    // Has session — check if profile is complete
    const { data } = await supabase
      .from("profiles")
      .select("full_name, year, branch")
      .eq("id", session.user.id)
      .maybeSingle();
    if (!data?.full_name || !data?.year || !data?.branch) {
      setPendingEmail(session.user.email ?? "");
      setStep("profile");
    } else {
      setStep("home");
    }
  };

  if (step === "splash") {
    return <SplashScreen onDone={handleSplashDone} />;
  }

  if (step === "welcome") {
    return <WelcomeCarousel onContinue={() => setStep("email")} />;
  }

  if (step === "email") {
    return (
      <EmailEntryScreen
        onSent={(e) => {
          setPendingEmail(e);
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
        onVerified={() => setStep("profile")}
        onBack={() => setStep("email")}
      />
    );
  }

  if (step === "profile") {
    return (
      <ProfileSetupScreen
        email={pendingEmail || session?.user.email || ""}
        onComplete={() => setStep("home")}
      />
    );
  }

  if (session) {
    return <HomePlaceholder user={session.user} onSignOut={() => setStep("welcome")} />;
  }

  return null;
};

export default Index;
