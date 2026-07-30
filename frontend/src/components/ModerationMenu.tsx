import { useState } from "react";
import { MoreVertical, Flag, Ban } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  REPORT_REASONS,
  blockUser,
  submitReport,
  type ReportTargetType,
} from "@/lib/moderation";

type Props = {
  /** The user this menu can block (the other party). */
  targetUserId: string;
  targetUserName?: string | null;
  /** What "Report" files against. Defaults to reporting the user. */
  reportTarget?: { type: ReportTargetType; id: string };
  /** Called after a successful block (e.g. to navigate away). */
  onBlocked?: () => void;
};

export function ModerationMenu({ targetUserId, targetUserName, reportTarget, onBlocked }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  const name = targetUserName || "this user";
  const target = reportTarget ?? { type: "user" as ReportTargetType, id: targetUserId };

  const doReport = async () => {
    if (!reason) return;
    setBusy(true);
    const res = await submitReport({ targetType: target.type, targetId: target.id, reason, details });
    setBusy(false);
    if (!res.ok) { toast.error(res.error!); return; }
    setReportOpen(false);
    setReason(null);
    setDetails("");
    toast.success("Thanks — our team will review this.");
  };

  const doBlock = async () => {
    setBusy(true);
    const res = await blockUser(targetUserId);
    setBusy(false);
    if (!res.ok) { toast.error(res.error!); return; }
    setBlockOpen(false);
    toast.success(`Blocked ${name}.`);
    onBlocked?.();
  };

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <button aria-label="More options" className="rounded-full p-2 hover:bg-muted">
            <MoreVertical className="h-5 w-5" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-44 p-1">
          <button
            onClick={() => { setMenuOpen(false); setReportOpen(true); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted"
          >
            <Flag className="h-4 w-4" /> Report
          </button>
          <button
            onClick={() => { setMenuOpen(false); setBlockOpen(true); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-muted"
          >
            <Ban className="h-4 w-4" /> Block {targetUserName ? "user" : ""}
          </button>
        </PopoverContent>
      </Popover>

      {/* Report dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Report {target.type === "user" ? name : `this ${target.type}`}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {REPORT_REASONS.map((r) => (
              <button
                key={r}
                onClick={() => setReason(r)}
                className={`flex w-full items-center rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                  reason === r ? "border-primary bg-primary/10 text-primary" : "border-border bg-card hover:border-primary/40"
                }`}
              >
                {r}
              </button>
            ))}
            <Textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Add details (optional)…"
              maxLength={500}
              className="min-h-[72px] rounded-xl border-input bg-input resize-none"
            />
          </div>
          <DialogFooter>
            <Button
              onClick={doReport}
              disabled={!reason || busy}
              className="h-11 w-full rounded-xl bg-gradient-gold text-primary-foreground shadow-gold disabled:opacity-40"
            >
              {busy ? "Submitting…" : "Submit report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Block confirm dialog */}
      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Block {name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You won't see their tasks or messages, and they won't be able to reach you.
            You can unblock them anytime from your profile.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setBlockOpen(false)} className="h-11 flex-1 rounded-xl">
              Cancel
            </Button>
            <Button onClick={doBlock} disabled={busy} className="h-11 flex-1 rounded-xl bg-destructive text-destructive-foreground">
              {busy ? "Blocking…" : "Block"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
