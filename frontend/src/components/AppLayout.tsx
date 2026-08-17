import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/Brand";
import { Home, ListTodo, MessageCircle, Plus, User, LogOut, Briefcase } from "lucide-react";
import { toast } from "sonner";
import { NotificationBell } from "@/components/NotificationBell";
import { getToken, fetchMe, signOut as authSignOut, getCachedUser, onUserChange } from "@/lib/authClient";
import { initPushNotifications, unregisterPushToken } from "@/lib/pushNotifications";

type Role = "asker" | "doer";

export const AppLayout = () => {
  const navigate = useNavigate();
  const loc = useLocation();
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const token = getToken();
    if (!token) { navigate("/", { replace: true }); return; }

    // Use cached user for instant render, then verify in background
    const cached = getCachedUser();
    if (cached?.role && cached?.full_name && cached?.year && cached?.branch) {
      setRole((cached.role === "doer" ? "doer" : "asker") as Role);
      setLoading(false);
    }

    fetchMe()
      .then((user) => {
        if (!mounted) return;
        if (!user) { navigate("/", { replace: true }); return; }
        if (!user.full_name || !user.year || !user.branch || !user.role) {
          navigate("/", { replace: true }); return;
        }
        setRole((user.role === "doer" ? "doer" : "asker") as Role);
        setLoading(false);
      })
      // Never hang on the loader if the verify call rejects: if we already have a
      // cached role we stay in; otherwise send the user back to sign-in.
      .catch(() => {
        if (!mounted) return;
        if (!getCachedUser()?.role) navigate("/", { replace: true });
      });

    return () => { mounted = false; };
  }, [navigate]);

  // React instantly to role/profile changes made elsewhere (e.g. the Profile
  // screen's role switch) without a remount or network fetch.
  useEffect(() => {
    return onUserChange((u) => {
      if (u.role) setRole((u.role === "doer" ? "doer" : "asker") as Role);
    });
  }, []);

  // Initialize push notifications only after login is confirmed
  useEffect(() => {
    if (!loading) {
      initPushNotifications();
    }
  }, [loading]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      </div>
    );
  }

  const isAsker = role === "asker";

  const signOut = async () => {
    // Remove this device's push token BEFORE clearing the session (the
    // unregister call is JWT-authenticated), so the next user on this
    // device doesn't inherit these notifications.
    await unregisterPushToken();
    authSignOut();
    toast.success("Signed out");
    navigate("/", { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex flex-col border-b border-border/60 bg-background/95" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="flex items-center justify-between px-5 py-3">
          <Wordmark className="text-xl" />
          <div className="flex items-center gap-2">
            <NotificationBell />
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-safe" style={{ paddingBottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}>
        <Outlet context={{ role }} />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/60 bg-background" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div className="relative mx-auto max-w-md px-2 py-2">
          {isAsker ? (
            <div className="grid grid-cols-5 items-center w-full">
              <Tab to="/browse" label="Browse" Icon={Home} active={loc.pathname.startsWith("/browse")} />
              <Tab to="/my-tasks" label="Tasks" Icon={ListTodo} active={loc.pathname.startsWith("/my-tasks")} />
              <div aria-hidden /> {/* Empty center slot for the FAB */}
              <Tab to="/chats" label="Chats" Icon={MessageCircle} active={loc.pathname.startsWith("/chat")} />
              <Tab to="/profile" label="Profile" Icon={User} active={loc.pathname.startsWith("/profile")} />
            </div>
          ) : (
            <div className="grid grid-cols-4 items-center w-full">
              <Tab to="/browse" label="Browse" Icon={Home} active={loc.pathname.startsWith("/browse")} />
              <Tab to="/my-bids" label="My Bids" Icon={Briefcase} active={loc.pathname.startsWith("/my-bids")} />
              <Tab to="/chats" label="Chats" Icon={MessageCircle} active={loc.pathname.startsWith("/chat")} />
              <Tab to="/profile" label="Profile" Icon={User} active={loc.pathname.startsWith("/profile")} />
            </div>
          )}

          {isAsker && (
            <NavLink
              to="/post-task"
              className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-gold text-primary-foreground shadow-gold"
              aria-label="Post task"
            >
              <Plus className="h-6 w-6" />
            </NavLink>
          )}
        </div>
      </nav>
    </div>
  );
};

const Tab = ({ to, label, Icon, active }: { to: string; label: string; Icon: typeof Home; active: boolean }) => (
  <NavLink
    to={to}
    className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
      active ? "text-primary" : "text-muted-foreground hover:text-foreground"
    }`}
  >
    <Icon className="h-5 w-5" />
    {label}
  </NavLink>
);
