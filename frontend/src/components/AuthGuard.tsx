import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken, fetchMe } from "@/lib/authClient";

export const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  // Having a token means "signed in". Trust it immediately so protected pages
  // render without waiting on the network (and so a slow/flaky /me never flashes
  // the login screen).
  const [ok, setOk] = useState(() => !!getToken());

  useEffect(() => {
    if (!getToken()) { navigate("/", { replace: true }); return; }
    setOk(true);
    // Refresh the profile in the background. fetchMe only clears the token on a
    // genuine auth rejection (401/403); transient errors leave it intact. So the
    // ONLY thing that logs the user out here is the token actually being gone.
    fetchMe().finally(() => {
      if (!getToken()) navigate("/", { replace: true });
    });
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
