import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { SplashScreen } from "@/components/onboarding/SplashScreen";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { EmailEntryScreen } from "@/components/onboarding/EmailEntryScreen";
import { OtpVerifyScreen } from "@/components/onboarding/OtpVerifyScreen";
import { ProfileSetupScreen } from "@/components/onboarding/ProfileSetupScreen";
import { HomePlaceholder } from "@/components/HomePlaceholder";
import { DEMO_MODE } from "@/lib/demo";

type Step = "splash" | "welcome" | "email" | "otp" | "profile" | "home";

const Index = () => {
  const [step, setStep] = useState<Step>("splash");
  const [session, setSession] = useState<Session | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");
  const [bootChecked, setBootChecked] = useState(false);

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

  const handleSplashDone = async () => {
    if (DEMO_MODE) {
      const profile = sessionStorage.getItem("demo_profile");
      const email = sessionStorage.getItem("demo_email");
      if (profile) {
        setPendingEmail(email ?? "");
        setStep("home");
      } else if (email) {
        setPendingEmail(email);
        setStep("profile");
      } else {
        setStep("welcome");
      }
      return;
    }
    if (!session) {
      setStep("welcome");
      return;
    }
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

  if (DEMO_MODE || session) {
    const email = session?.user.email ?? pendingEmail;
    return <HomePlaceholder user={{ email }} onSignOut={() => setStep("welcome")} />;
  }

  return null;
};

export default Index;
