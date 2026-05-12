import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Camera, Check, Briefcase, Hammer, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DEMO_MODE } from "@/lib/demo";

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

type Role = "asker" | "doer" | "both";

const ROLE_OPTIONS: { value: Role; title: string; sub: string; Icon: typeof Briefcase }[] = [
  { value: "asker", title: "Asker", sub: "Post tasks for others to complete", Icon: Briefcase },
  { value: "doer", title: "Doer", sub: "Bid on tasks and earn money", Icon: Hammer },
  { value: "both", title: "Both", sub: "Post tasks and bid on others'", Icon: Users },
];

export const ProfileSetupScreen = ({ email, onComplete }: { email: string; onComplete: () => void }) => {
  const [fullName, setFullName] = useState("");
  const [year, setYear] = useState("");
  const [branch, setBranch] = useState("");
  const [bio, setBio] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [loading, setLoading] = useState(false);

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
      if (DEMO_MODE) {
        const profile = { full_name: fullName.trim(), year, branch, bio: bio.trim() || null, role };
        try { sessionStorage.setItem("demo_profile", JSON.stringify(profile)); } catch {}
        toast.success("Profile created! (demo)");
        onComplete();
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Session expired");
        return;
      }
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          year,
          branch,
          bio: bio.trim() || null,
          role: role as Role,
        })
        .eq("id", user.id);
      if (error) {
        toast.error(error.message);
        return;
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
              <AvatarFallback className="bg-transparent font-display text-3xl font-bold text-gradient-gold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              disabled
              className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-gold text-primary-foreground opacity-50"
              aria-label="Upload photo (coming soon)"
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
