// Client helpers for blocking, reporting, and account deletion.
// All calls go through the Supabase client under RLS (per-user JWT).

import { supabase } from "@/integrations/supabase/client";
import { getCachedUser, clearToken } from "@/lib/authClient";

// blocked_users / reports / delete_my_account are newer than the generated
// Database types, so use an untyped handle for them (same pattern as elsewhere).
const db = supabase as any;

export type ReportTargetType = "task" | "message" | "user";

export const REPORT_REASONS = [
  "Spam or scam",
  "Harassment or abuse",
  "Inappropriate content",
  "Fraud or payment issue",
  "Impersonation",
  "Other",
] as const;

/** IDs of users the current user has blocked. Empty on any error. */
export async function getBlockedIds(): Promise<Set<string>> {
  const { data, error } = await db.from("blocked_users").select("blocked_id");
  if (error || !data) return new Set();
  return new Set(data.map((r: { blocked_id: string }) => r.blocked_id));
}

/** Blocked users joined with their profile names, for the Profile screen. */
export async function listBlocked(): Promise<
  { id: string; full_name: string | null }[]
> {
  const { data } = await db
    .from("blocked_users")
    .select("blocked_id, created_at")
    .order("created_at", { ascending: false });
  const ids = (data ?? []).map((r: { blocked_id: string }) => r.blocked_id);
  if (!ids.length) return [];
  const { data: profs } = await db
    .from("profiles")
    .select("id, full_name")
    .in("id", ids);
  const map = new Map((profs ?? []).map((p: any) => [p.id, p.full_name]));
  return ids.map((id) => ({ id, full_name: map.get(id) ?? null }));
}

export async function blockUser(blockedId: string): Promise<{ ok: boolean; error?: string }> {
  const me = getCachedUser();
  if (!me) return { ok: false, error: "Not signed in" };
  if (me.id === blockedId) return { ok: false, error: "You can't block yourself" };
  const { error } = await db
    .from("blocked_users")
    .upsert({ blocker_id: me.id, blocked_id: blockedId }, { onConflict: "blocker_id,blocked_id" });
  if (error) return { ok: false, error: "Couldn't block this user" };
  return { ok: true };
}

export async function unblockUser(blockedId: string): Promise<{ ok: boolean }> {
  const me = getCachedUser();
  if (!me) return { ok: false };
  const { error } = await db
    .from("blocked_users")
    .delete()
    .eq("blocker_id", me.id)
    .eq("blocked_id", blockedId);
  return { ok: !error };
}

export async function submitReport(params: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const me = getCachedUser();
  if (!me) return { ok: false, error: "Not signed in" };
  const { error } = await db.from("reports").insert({
    reporter_id: me.id,
    target_type: params.targetType,
    target_id: params.targetId,
    reason: params.reason,
    details: params.details?.trim() || null,
  });
  if (error) return { ok: false, error: "Couldn't submit report" };
  return { ok: true };
}

/**
 * Permanently delete the signed-in user's account and all their data, then
 * clear the local session. Best-effort push-token cleanup first.
 */
export async function deleteAccount(): Promise<{ ok: boolean; error?: string }> {
  try {
    const { unregisterPushToken } = await import("@/lib/pushNotifications");
    await unregisterPushToken().catch(() => {});
  } catch {
    /* push module optional */
  }
  const { error } = await db.rpc("delete_my_account");
  if (error) return { ok: false, error: "Couldn't delete your account. Please try again." };
  clearToken();
  return { ok: true };
}
