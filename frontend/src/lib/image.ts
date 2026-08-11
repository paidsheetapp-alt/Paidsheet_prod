// Client-side image downscale + recompress before upload. Phone photos are
// often 3–10 MB; shrinking them to a sane size makes uploads fast and keeps
// chat/avatar rendering smooth. Falls back to the original file on any failure.

type CompressOpts = {
  maxDim?: number; // longest edge, px
  quality?: number; // 0..1 for JPEG/WebP
};

// WebP encodes ~25–35% smaller than JPEG at equal quality, so uploads finish
// sooner. Not every engine can *encode* it (older Safari), so feature-detect
// once and cache the result.
let webpSupport: boolean | null = null;
function canEncodeWebp(): boolean {
  if (webpSupport !== null) return webpSupport;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    webpSupport = c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    webpSupport = false;
  }
  return webpSupport;
}

export async function compressImage(file: File, opts: CompressOpts = {}): Promise<File> {
  const maxDim = opts.maxDim ?? 1280;
  const quality = opts.quality ?? 0.82;
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  try {
    // Probe dimensions cheaply first so we can ask the decoder to downscale in
    // the SAME pass it decodes — decoding a 12 MP photo at full res just to
    // shrink it is the slow part. `resizeQuality: "high"` keeps it crisp.
    const probe = await createImageBitmap(file);
    const srcW = probe.width;
    const srcH = probe.height;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));

    // Already small enough and reasonably sized — leave it alone.
    if (scale === 1 && file.size <= 600 * 1024) { probe.close?.(); return file; }

    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    // Re-decode straight to target size (fast path); reuse the probe if no
    // downscale is needed.
    let bitmap = probe;
    if (scale < 1) {
      probe.close?.();
      bitmap = await createImageBitmap(file, {
        resizeWidth: w,
        resizeHeight: h,
        resizeQuality: "high",
      });
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bitmap.close?.(); return file; }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();

    const type = canEncodeWebp() ? "image/webp" : "image/jpeg";
    const blob: Blob | null = await new Promise((res) =>
      canvas.toBlob(res, type, quality),
    );
    if (!blob || blob.size >= file.size) return file; // no gain — keep original

    const ext = type === "image/webp" ? ".webp" : ".jpg";
    const name = file.name.replace(/\.[^.]+$/, "") + ext;
    return new File([blob], name, { type, lastModified: Date.now() });
  } catch {
    return file;
  }
}
