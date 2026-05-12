import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_MODE } from "@/lib/demo";

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (DEMO_MODE) {
      if (sessionStorage.getItem("demo_profile")) setOk(true);
      else navigate("/", { replace: true });
      return;
    }
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) navigate("/", { replace: true });
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate("/", { replace: true });
      else setOk(true);
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  if (!ok) return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>;
  return <>{children}</>;
};
