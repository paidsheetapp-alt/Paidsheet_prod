import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/Brand";
import { Home, ListTodo, MessageCircle, Plus, User, LogOut, Briefcase } from "lucide-react";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";
import { NotificationBell } from "@/components/NotificationBell";

type Role = "asker" | "doer";

export const AppLayout = () => {
  const navigate = useNavigate();
  const loc = useLocation();
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (DEMO_MODE) {
      try {
        const raw = sessionStorage.getItem("demo_profile");
        if (!raw) { navigate("/", { replace: true }); return; }
        const p = JSON.parse(raw);
        const r = (p.role === "doer" ? "doer" : "asker") as Role;
        setRole(r);
        setLoading(false);
      } catch { navigate("/", { replace: true }); }
      return;
    }
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        navigate("/", { replace: true });
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name, year, branch, role")
        .eq("id", data.session.user.id)
        .maybeSingle();
      if (!mounted) return;
      if (!prof?.full_name || !prof?.year || !prof?.branch || !prof?.role) {
        navigate("/", { replace: true });
        return;
      }
      setRole((prof.role === "doer" ? "doer" : "asker") as Role);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) navigate("/", { replace: true });
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>
    );
  }

  const isAsker = role === "asker";

  const signOut = async () => {
    if (DEMO_MODE) {
      try {
        sessionStorage.removeItem("demo_profile");
        sessionStorage.removeItem("demo_email");
        sessionStorage.removeItem("demo_db_v1");
      } catch {}
    } else {
      await supabase.auth.signOut();
    }
    toast.success("Signed out");
    navigate("/", { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/80 px-5 py-3 backdrop-blur">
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
      </header>

      <main className="flex-1 pb-24">
        <Outlet context={{ role }} />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur">
        <div className="relative mx-auto max-w-md px-2 py-2">
          {isAsker ? (
            <div className="flex items-center">
              <Tab to="/my-tasks" label="Tasks" Icon={ListTodo} active={loc.pathname.startsWith("/my-tasks")} />
              <Tab to="/chats" label="Chats" Icon={MessageCircle} active={loc.pathname.startsWith("/chat")} />
              <div className="w-16 shrink-0" aria-hidden />
              <Tab to="/profile" label="Profile" Icon={User} active={loc.pathname.startsWith("/profile")} />
              <div className="flex-1" aria-hidden />
            </div>
          ) : (
            <div className="flex items-center">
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
