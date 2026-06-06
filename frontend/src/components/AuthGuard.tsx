import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken, fetchMe } from "@/lib/authClient";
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
    const token = getToken();
    if (!token) { navigate("/", { replace: true }); return; }
    fetchMe().then((user) => {
      if (!user) navigate("/", { replace: true });
      else setOk(true);
    });
  }, [navigate]);

  if (!ok) return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>;
  return <>{children}</>;
};
