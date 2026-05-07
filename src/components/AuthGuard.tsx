import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);

  useEffect(() => {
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
