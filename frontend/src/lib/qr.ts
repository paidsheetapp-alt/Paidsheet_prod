import { supabase } from "@/integrations/supabase/client";
import { fetchMe } from "@/lib/authClient";
import { compressImage } from "@/lib/image";

export const MAX_QR_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Uploads a payment (UPI / Google Pay) QR image to the public `avatars` bucket
 * and saves its URL on the user's profile. Path convention: {userId}/qr/{uuid}.{ext}
 * — folder[1] must be the user id per storage RLS. Returns the public URL.
 */
export async function uploadPaymentQr(
  file: File,
  userId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!file.type.startsWith("image/")) return { ok: false, error: "Please pick an image file" };
  if (file.size > MAX_QR_BYTES) return { ok: false, error: "Image too large — max 5 MB" };

  // QR codes need enough resolution to stay scannable — downscale gently.
  const img = await compressImage(file, { maxDim: 1024, quality: 0.9 });
  const ext = (img.name.split(".").pop() || "jpg").toLowerCase();
  const path = `${userId}/qr/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("avatars")
    .upload(path, img, { contentType: img.type, upsert: true });
  if (upErr) return { ok: false, error: upErr.message };

  const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
  const url = pub.publicUrl;

  const { error: updErr } = await supabase
    .from("profiles")
    .update({ payment_qr_url: url } as any)
    .eq("id", userId);
  if (updErr) return { ok: false, error: updErr.message };

  // Refresh the cached user so the saved QR is available everywhere immediately.
  await fetchMe().catch(() => {});
  return { ok: true, url };
}
