import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { LogOut, Trash2, Ban } from "lucide-react";
import { toast } from "sonner";
import { RatingSummary } from "@/components/RatingSummary";
import { currentUser, updateCachedUser } from "@/lib/authClient";
import { listBlocked, unblockUser, deleteAccount } from "@/lib/moderation";
import { PRIVACY_POLICY_URL, SUPPORT_EMAIL } from "@/lib/appLinks";
import { Shield, Mail, Camera, QrCode } from "lucide-react";
import { BACHELOR_LABEL, HUSTLER_LABEL } from "@/lib/roles";
import { Skeleton } from "@/components/ui/skeleton";
import { uploadAvatar } from "@/lib/avatar";
import { uploadPaymentQr } from "@/lib/qr";

type Profile = {
  id: string;
  full_name: string | null;
  branch: string | null;
  year: string | null;
  bio: string | null;
  role: string | null;
  avatar_url: string | null;
  payment_qr_url: string | null;
};

const Profile = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<{ id: string; full_name: string | null }[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notifyNew, setNotifyNew] = useState(true);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [qrUploading, setQrUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const qrRef = useRef<HTMLInputElement>(null);

  const changeAvatar = async (file: File) => {
    if (!profile || avatarUploading) return;
    setAvatarUploading(true);
    const res = await uploadAvatar(file, profile.id);
    setAvatarUploading(false);
    if (!res.ok) { toast.error(res.error ?? "Couldn't upload photo"); return; }
    setProfile((p) => (p ? { ...p, avatar_url: res.url ?? null } : p));
    toast.success("Photo updated");
  };

  const changeQr = async (file: File) => {
    if (!profile || qrUploading) return;
    setQrUploading(true);
    const res = await uploadPaymentQr(file, profile.id);
    setQrUploading(false);
    if (!res.ok) { toast.error(res.error ?? "Couldn't upload QR code"); return; }
    setProfile((p) => (p ? { ...p, payment_qr_url: res.url ?? null } : p));
    toast.success("Payment QR updated");
  };

  useEffect(() => {
    const load = async () => {
      const user = await currentUser();
      if (!user) return;
      setEmail(user.email ?? "");
      setProfile(user as Profile);
      setRole(user.role ?? "");
      setBlocked(await listBlocked());
      const { data: prefs } = await supabase
        .from("profiles")
        .select("notify_new_tasks")
        .eq("id", user.id)
        .maybeSingle();
      if (prefs) setNotifyNew((prefs as any).notify_new_tasks ?? true);
    };
    load();
  }, []);

  const toggleNotifyNew = async () => {
    if (!profile) return;
    const next = !notifyNew;
    setNotifyNew(next);
    const { error } = await supabase
      .from("profiles")
      .update({ notify_new_tasks: next } as any)
      .eq("id", profile.id);
    if (error) { setNotifyNew(!next); toast.error("Couldn't update setting"); }
  };

  const handleUnblock = async (id: string) => {
    const res = await unblockUser(id);
    if (!res.ok) { toast.error("Couldn't unblock"); return; }
    setBlocked((prev) => prev.filter((b) => b.id !== id));
    toast.success("Unblocked");
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteAccount();
    setDeleting(false);
    if (!res.ok) { toast.error(res.error!); return; }
    toast.success("Your account has been deleted.");
    navigate("/", { replace: true });
  };

  const saveRole = async () => {
    if (!profile || role === profile.role) return;
    const prevRole = profile.role;
    // Optimistic: flip the UI (bottom nav, FAB, etc.) the same tick by updating
    // local state + the broadcast cache. The DB write happens in the background;
    // we revert if it fails.
    setProfile({ ...profile, role });
    updateCachedUser({ role });
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ role }).eq("id", profile.id);
    setSaving(false);
    if (error) {
      setProfile({ ...profile, role: prevRole });
      setRole(prevRole ?? "");
      updateCachedUser({ role: prevRole });
      toast.error(error.message);
      return;
    }
    toast.success("Role updated");
  };

  const signOut = () => {
    import("@/lib/authClient").then(({ signOut: authSignOut }) => authSignOut());
    navigate("/", { replace: true });
  };

  if (!profile) {
    return (
      <div className="px-5 pt-4">
        <Skeleton className="mb-4 h-9 w-32" />
        <div className="rounded-2xl border border-border bg-card p-5 text-center">
          <Skeleton className="mx-auto h-20 w-20 rounded-full" />
          <Skeleton className="mx-auto mt-3 h-5 w-40" />
          <Skeleton className="mx-auto mt-2 h-3 w-52" />
          <Skeleton className="mx-auto mt-2 h-3 w-32" />
        </div>
        <Skeleton className="mt-6 h-12 w-full rounded-xl" />
        <Skeleton className="mt-3 h-11 w-full rounded-xl" />
      </div>
    );
  }

  const initials = (profile.full_name ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="px-5 pt-4 animate-fade-in">
      <h1 className="font-display text-3xl font-bold tracking-tight mb-4">Profile</h1>

      <div className="rounded-2xl border border-border bg-card p-5 text-center">
        <div className="relative mx-auto h-20 w-20">
          <Avatar className="h-20 w-20 border-2 border-primary/30 bg-gradient-gold-soft">
            {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.full_name ?? "You"} />}
            <AvatarFallback className="bg-transparent font-display text-2xl font-bold text-primary">
              {initials || "?"}
            </AvatarFallback>
          </Avatar>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) changeAvatar(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={avatarUploading}
            onClick={() => fileRef.current?.click()}
            className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-gold text-primary-foreground shadow-gold disabled:opacity-50"
            aria-label="Change photo"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="mt-3 font-display text-xl font-bold">{profile.full_name}</p>
        <p className="text-xs text-muted-foreground">{email}</p>
        <p className="mt-1 text-sm text-muted-foreground">{profile.year} · {profile.branch}</p>
        <div className="mt-3 flex justify-center">
          <RatingSummary userId={profile.id} />
        </div>
        {profile.bio && <p className="mt-3 text-sm">{profile.bio}</p>}
      </div>

      <div className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Reviews</h2>
        <RatingSummary userId={profile.id} showList />
      </div>

      <div className="mt-6 space-y-2">
        <label className="text-sm font-medium">Role</label>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="h-12 rounded-xl border-input bg-input">
            <SelectValue placeholder="Select role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="asker">{BACHELOR_LABEL}</SelectItem>
            <SelectItem value="doer">{HUSTLER_LABEL}</SelectItem>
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

      <div className="mt-6 space-y-2">
        <label className="text-sm font-medium">Payment QR</label>
        <p className="text-xs text-muted-foreground">
          Your Google Pay / UPI QR — peers scan it to pay you after a task.
        </p>
        <input
          ref={qrRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) changeQr(f);
            e.target.value = "";
          }}
        />
        {profile.payment_qr_url ? (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            <img src={profile.payment_qr_url} alt="Your payment QR" className="h-20 w-20 rounded-lg object-cover" />
            <button
              type="button"
              disabled={qrUploading}
              onClick={() => qrRef.current?.click()}
              className="text-sm font-medium text-primary hover:underline disabled:opacity-50"
            >
              {qrUploading ? "Uploading…" : "Change QR"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={qrUploading}
            onClick={() => qrRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-input py-3 text-sm font-medium text-muted-foreground hover:border-primary/40 hover:text-primary disabled:opacity-50"
          >
            <QrCode className="h-4 w-4" /> {qrUploading ? "Uploading…" : "Upload QR code"}
          </button>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
        <div className="min-w-0 pr-3">
          <p className="text-sm font-medium">New task alerts</p>
          <p className="text-xs text-muted-foreground">Get notified when a task is posted</p>
        </div>
        <button
          role="switch"
          aria-checked={notifyNew}
          onClick={toggleNotifyNew}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${notifyNew ? "bg-primary" : "bg-muted"}`}
        >
          <span
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${notifyNew ? "left-[22px]" : "left-0.5"}`}
          />
        </button>
      </div>

      {blocked.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Ban className="h-4 w-4" /> Blocked users
          </h2>
          <ul className="space-y-2">
            {blocked.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2.5">
                <span className="truncate text-sm">{b.full_name ?? "Student"}</span>
                <button
                  onClick={() => handleUnblock(b.id)}
                  className="shrink-0 rounded-lg px-3 py-1 text-xs font-medium text-primary hover:bg-muted"
                >
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 space-y-2">
        <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Legal &amp; support</h2>
        <a
          href={PRIVACY_POLICY_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm hover:bg-muted"
        >
          <Shield className="h-4 w-4 text-muted-foreground" /> Privacy Policy
        </a>
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=PaidSheet%20support`}
          className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm hover:bg-muted"
        >
          <Mail className="h-4 w-4 text-muted-foreground" /> Contact &amp; report a problem
        </a>
      </div>

      <Button
        variant="outline"
        onClick={signOut}
        className="mt-6 h-11 w-full rounded-xl border-border bg-card"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </Button>

      <button
        onClick={() => setDeleteOpen(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-destructive hover:bg-destructive/10"
      >
        <Trash2 className="h-4 w-4" /> Delete account
      </button>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This permanently deletes your profile, tasks, bids, chats, and ratings.
            This cannot be undone.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)} className="h-11 flex-1 rounded-xl">
              Cancel
            </Button>
            <Button onClick={handleDelete} disabled={deleting} className="h-11 flex-1 rounded-xl bg-destructive text-destructive-foreground">
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Profile;
