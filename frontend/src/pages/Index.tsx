import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SplashScreen } from "@/components/onboarding/SplashScreen";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { EmailEntryScreen } from "@/components/onboarding/EmailEntryScreen";
import { OtpVerifyScreen } from "@/components/onboarding/OtpVerifyScreen";
import { ProfileSetupScreen } from "@/components/onboarding/ProfileSetupScreen";
import { fetchMe, getToken } from "@/lib/authClient";

type Step = "splash" | "welcome" | "email" | "otp" | "profile";

const Index = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("splash");
  const [pendingEmail, setPendingEmail] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);

  const routeAfterAuth = async () => {
    const user = await fetchMe();
    if (!user) { setStep("email"); return; }
    if (!user.full_name || !user.year || !user.branch || !user.role) {
      setPendingEmail(user.email);
      setStep("profile");
    } else {
      navigate(user.role === "doer" ? "/browse" : "/my-tasks", { replace: true });
    }
  };

  const handleSplashDone = async () => {
    if (getToken()) {
      await routeAfterAuth();
    } else {
      setStep("welcome");
    }
  };

  if (step === "splash") return <SplashScreen onDone={handleSplashDone} />;
  if (step === "welcome") return <WelcomeCarousel onContinue={() => setStep("email")} />;

  if (step === "email") {
    return (
      <EmailEntryScreen
        onSent={(email) => {
          setPendingEmail(email);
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
        onVerified={(newUser) => {
          if (newUser) {
            setIsNewUser(true);
            setStep("profile");
          } else {
            routeAfterAuth();
          }
        }}
        onBack={() => setStep("email")}
      />
    );
  }

  if (step === "profile") {
    return (
      <ProfileSetupScreen
        email={pendingEmail}
        onComplete={async () => {
          await routeAfterAuth();
        }}
      />
    );
  }

  return null;
};

export default Index;
