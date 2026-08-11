import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SplashScreen } from "@/components/onboarding/SplashScreen";
import { fetchMe, getToken } from "@/lib/authClient";

// Onboarding is only reached by logged-out / new users — lazy-load it so signed-in
// users never download this code, keeping the initial bundle small.
const WelcomeCarousel = lazy(() => import("@/components/onboarding/WelcomeCarousel").then((m) => ({ default: m.WelcomeCarousel })));
const EmailEntryScreen = lazy(() => import("@/components/onboarding/EmailEntryScreen").then((m) => ({ default: m.EmailEntryScreen })));
const OtpVerifyScreen = lazy(() => import("@/components/onboarding/OtpVerifyScreen").then((m) => ({ default: m.OtpVerifyScreen })));
const ProfileSetupScreen = lazy(() => import("@/components/onboarding/ProfileSetupScreen").then((m) => ({ default: m.ProfileSetupScreen })));

type Step = "splash" | "welcome" | "email" | "otp" | "profile";

const Index = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("splash");
  const [pendingEmail, setPendingEmail] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);
  // Kick off the auth check as soon as we mount so the network round-trip
  // overlaps the splash animation instead of starting after it.
  const authProbe = useRef<Promise<Awaited<ReturnType<typeof fetchMe>> | null> | null>(null);

  useEffect(() => {
    authProbe.current = getToken()
      ? fetchMe().catch(() => null)
      : Promise.resolve(null);
  }, []);

  const routeAfterAuth = async (preloaded?: Awaited<ReturnType<typeof fetchMe>> | null) => {
    const user = preloaded !== undefined ? preloaded : await fetchMe().catch(() => null);
    if (!user) { setStep("email"); return; }
    if (!user.full_name || !user.year || !user.branch || !user.role) {
      setPendingEmail(user.email);
      setStep("profile");
    } else {
      navigate(user.role === "doer" ? "/browse" : "/my-tasks", { replace: true });
    }
  };

  const handleSplashDone = async () => {
    if (!getToken()) { setStep("welcome"); return; }
    // Await the probe started on mount (already in flight during the splash).
    const user = await (authProbe.current ?? fetchMe().catch(() => null));
    if (!user) { setStep("welcome"); return; }
    await routeAfterAuth(user);
  };

  if (step === "splash") return <SplashScreen onDone={handleSplashDone} />;

  const fallback = (
    <div className="flex min-h-dvh items-center justify-center">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    </div>
  );

  return (
    <Suspense fallback={fallback}>
      {step === "welcome" && <WelcomeCarousel onContinue={() => setStep("email")} />}
      {step === "email" && (
        <EmailEntryScreen
          onSent={(email) => {
            setPendingEmail(email);
            setStep("otp");
          }}
          onBack={() => setStep("welcome")}
        />
      )}
      {step === "otp" && (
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
      )}
      {step === "profile" && (
        <ProfileSetupScreen
          email={pendingEmail}
          onComplete={async () => {
            await routeAfterAuth();
          }}
        />
      )}
    </Suspense>
  );
};

export default Index;
