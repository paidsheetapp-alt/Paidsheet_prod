import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Check, Briefcase, Hammer, QrCode } from "lucide-react";
import { toast } from "sonner";
import { updateProfile, fetchMe } from "@/lib/authClient";
import { uploadAvatar, MAX_AVATAR_BYTES } from "@/lib/avatar";
import { uploadPaymentQr, MAX_QR_BYTES } from "@/lib/qr";

const YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year", "Postgraduate"];
const BRANCHES = [
  "Computer Science (COE)",
  "Information Technology (IT)",
  "Software Engineering (SE)",
  "Mathematics & Computing (MCE)",
  "Electronics & Communication (ECE)",
  "Electrical Engineering (EE)",
  "Mechanical Engineering (ME)",
  "Civil Engineering (CE)",
  "Production & Industrial (PIE)",
  "Environmental Engineering (ENE)",
  "Polymer Science (PSE)",
  "Bio-Technology (BT)",
  "Other",
];

type Role = "asker" | "doer";

const ROLE_OPTIONS: { value: Role; title: string; sub: string; Icon: typeof Briefcase }[] = [
  { value: "asker", title: "Bachelor", sub: "Post tasks for others to complete", Icon: Briefcase },
  { value: "doer", title: "Hustler", sub: "Bid on tasks and earn money", Icon: Hammer },
];

export const ProfileSetupScreen = ({ email, onComplete }: { email: string; onComplete: () => void }) => {
  const [fullName, setFullName] = useState("");
  const [year, setYear] = useState("");
  const [branch, setBranch] = useState("");
  const [bio, setBio] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [loading, setLoading] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const qrRef = useRef<HTMLInputElement>(null);

  const pickAvatar = (file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Please pick an image file"); return; }
    if (file.size > MAX_AVATAR_BYTES) { toast.error("Image too large — max 5 MB"); return; }
    setAvatarFile(file);
    setAvatarPreview((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
  };

  const pickQr = (file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Please pick an image file"); return; }
    if (file.size > MAX_QR_BYTES) { toast.error("Image too large — max 5 MB"); return; }
    setQrFile(file);
    setQrPreview((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
  };

  const initials = fullName
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

  const isValid = fullName.trim().length >= 2 && year && branch && role;

  const submit = async () => {
    if (!isValid || loading) return;
    setLoading(true);
    try {
      const result = await updateProfile({
        full_name: fullName.trim(),
        year,
        branch,
        bio: bio.trim() || undefined,
        role: role as Role,
      });
      if (!result.ok) {
        toast.error(result.error ?? "Failed to save profile");
        return;
      }
      // Upload the chosen avatar now that the profile row exists. Best-effort:
      // a failed avatar upload shouldn't block entering the app.
      if (avatarFile || qrFile) {
        const me = await fetchMe().catch(() => null);
        if (me?.id) {
          if (avatarFile) {
            const up = await uploadAvatar(avatarFile, me.id);
            if (!up.ok) toast.error(up.error ?? "Couldn't upload photo");
          }
          if (qrFile) {
            const upQr = await uploadPaymentQr(qrFile, me.id);
            if (!upQr.ok) toast.error(upQr.error ?? "Couldn't upload QR code");
          }
        }
      }
      toast.success("Profile created!");
      onComplete();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 animate-fade-in">
      <header className="space-y-2 animate-fade-in-up">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">Step 3 of 3</p>
        <h1 className="font-display text-4xl font-bold tracking-tight">Set up profile</h1>
        <p className="text-muted-foreground">A few quick details so peers know who they're working with.</p>
      </header>

      <div className="flex-1 space-y-6 py-8">
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <Avatar className="h-24 w-24 border-2 border-primary/30 bg-gradient-gold-soft">
              {avatarPreview && <AvatarImage src={avatarPreview} alt="Your photo" />}
              <AvatarFallback className="bg-transparent font-display text-3xl font-bold text-gradient-gold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickAvatar(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-gold text-primary-foreground shadow-gold"
              aria-label="Upload photo"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{email}</p>
        </div>

        <div className="space-y-3">
          <label className="text-sm font-medium">I want to join as</label>
          <div className="grid gap-2">
            {ROLE_OPTIONS.map(({ value, title, sub, Icon }) => {
              const active = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRole(value)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-primary bg-gradient-gold-soft shadow-gold"
                      : "border-input bg-input hover:border-primary/40"
                  }`}
                >
                  <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${active ? "bg-gradient-gold text-primary-foreground" : "bg-muted text-primary"}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">{title}</p>
                    <p className="text-xs text-muted-foreground">{sub}</p>
                  </div>
                  {active && <Check className="h-5 w-5 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Full name</label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="h-12 rounded-xl border-input bg-input"
              maxLength={60}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Year</label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="h-12 rounded-xl border-input bg-input">
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {YEARS.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Branch</label>
              <Select value={branch} onValueChange={setBranch}>
                <SelectTrigger className="h-12 rounded-xl border-input bg-input">
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {BRANCHES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Short bio <span className="text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What are you good at? e.g. Great at DSA, can help with SE assignments."
              className="min-h-[88px] rounded-xl border-input bg-input resize-none"
              maxLength={160}
            />
            <p className="text-right text-xs text-muted-foreground">{bio.length}/160</p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Payment QR <span className="text-muted-foreground">(optional)</span>
            </label>
            <p className="text-xs text-muted-foreground">
              Add your Google Pay / UPI QR so peers can pay you after a task. You can change it anytime in Profile.
            </p>
            <input
              ref={qrRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickQr(f);
                e.target.value = "";
              }}
            />
            {qrPreview ? (
              <div className="flex items-center gap-3 rounded-xl border border-input bg-input p-3">
                <img src={qrPreview} alt="Your QR code" className="h-16 w-16 rounded-lg object-cover" />
                <button
                  type="button"
                  onClick={() => qrRef.current?.click()}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Change QR
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => qrRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-input py-3 text-sm font-medium text-muted-foreground hover:border-primary/40 hover:text-primary"
              >
                <QrCode className="h-4 w-4" /> Upload QR code
              </button>
            )}
          </div>
        </div>
      </div>

      <Button
        size="lg"
        disabled={!isValid || loading}
        onClick={submit}
        className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95 disabled:opacity-40"
      >
        {loading ? "Saving..." : (<>Enter PaidSheet <Check className="h-5 w-5" /></>)}
      </Button>
    </div>
  );
};
