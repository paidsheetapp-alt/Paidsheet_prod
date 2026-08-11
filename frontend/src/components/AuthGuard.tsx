import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken, fetchMe } from "@/lib/authClient";

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) { navigate("/", { replace: true }); return; }
    fetchMe()
      .then((user) => {
        if (!user) navigate("/", { replace: true });
        else setOk(true);
      })
      // On a network failure fetchMe already resolves null, but guard anyway so
      // we never hang on the loader — send the user back to a recoverable state.
      .catch(() => navigate("/", { replace: true }));
  }, [navigate]);

  if (!ok) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      </div>
    );
  }
  return <>{children}</>;
};
