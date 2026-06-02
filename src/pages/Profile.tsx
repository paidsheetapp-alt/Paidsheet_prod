import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";
import { demoStore, DEMO_USER_ID } from "@/lib/demoStore";
import { RatingSummary } from "@/components/RatingSummary";

type Profile = {
  id: string;
  full_name: string | null;
  branch: string | null;
  year: string | null;
  bio: string | null;
  role: string | null;
};

const Profile = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (DEMO_MODE) {
        const p = demoStore.getProfile(DEMO_USER_ID);
        if (!p) return;
        const prof: Profile = {
          id: p.id, full_name: p.full_name, branch: p.branch, year: p.year,
          bio: p.bio ?? null, role: p.role ?? null,
        };
        setProfile(prof);
        setEmail(demoStore.getMeEmail());
        setRole(prof.role ?? "");
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? "");
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      setProfile(data as Profile);
      setRole((data as Profile)?.role ?? "");
    };
    load();
  }, []);

  const saveRole = async () => {
    if (!profile) return;
    setSaving(true);
    if (DEMO_MODE) {
      demoStore.updateMyProfile({ role });
      setProfile({ ...profile, role });
      setSaving(false);
      toast.success("Role updated");
      return;
    }
    const { error } = await supabase.from("profiles").update({ role }).eq("id", profile.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Role updated");
  };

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
    navigate("/", { replace: true });
  };

  if (!profile) return <p className="px-5 pt-10 text-center text-sm text-muted-foreground">Loading…</p>;

  const initials = (profile.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-4">Profile</h1>

      <div className="rounded-2xl border border-border bg-card p-5 text-center">
        <Avatar className="mx-auto h-20 w-20 border-2 border-primary/30 bg-gradient-gold-soft">
          <AvatarFallback className="bg-transparent font-display text-2xl font-bold text-primary">
            {initials || "?"}
          </AvatarFallback>
        </Avatar>
        <p className="mt-3 font-display text-xl font-bold">{profile.full_name}</p>
        <p className="text-xs text-muted-foreground">{email}</p>
        <p className="mt-1 text-sm text-muted-foreground">{profile.year} · {profile.branch}</p>
        {!DEMO_MODE && (
          <div className="mt-3 flex justify-center">
            <RatingSummary userId={profile.id} />
          </div>
        )}
        {profile.bio && <p className="mt-3 text-sm">{profile.bio}</p>}
      </div>

      {!DEMO_MODE && (
        <div className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Reviews</h2>
          <RatingSummary userId={profile.id} showList />
        </div>
      )}

      <div className="mt-6 space-y-2">
        <label className="text-sm font-medium">Role</label>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="h-12 rounded-xl border-input bg-input">
            <SelectValue placeholder="Select role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="asker">Asker</SelectItem>
            <SelectItem value="doer">Doer</SelectItem>
            <SelectItem value="both">Both</SelectItem>
          </SelectContent>
        </Select>
        <Button
          onClick={saveRole}
          disabled={saving || role === profile.role}
          className="h-11 w-full rounded-xl bg-gradient-gold text-primary-foreground shadow-gold disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save role"}
        </Button>
      </div>

      <Button
        variant="outline"
        onClick={signOut}
        className="mt-6 h-11 w-full rounded-xl border-border bg-card"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
    </div>
  );
};

export default Profile;
