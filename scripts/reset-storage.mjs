// Clears all files from the avatars + chat-images buckets via the Storage API.
// SQL can't delete storage.objects (protect_delete trigger), so we do it here.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/reset-storage.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }

const supabase = createClient(url, key, { auth: { persistSession: false } });
const BUCKETS = ["avatars", "chat-images"];

// Recursively collect every file path under a prefix.
async function listAll(bucket, prefix = "") {
  const out = [];
  const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
  for (const item of data ?? []) {
    const full = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      out.push(...await listAll(bucket, full)); // folder → recurse
    } else {
      out.push(full);
    }
  }
  return out;
}

for (const bucket of BUCKETS) {
  try {
    const paths = await listAll(bucket);
    if (paths.length === 0) { console.log(`${bucket}: already empty`); continue; }
    const { error } = await supabase.storage.from(bucket).remove(paths);
    if (error) throw new Error(error.message);
    console.log(`${bucket}: removed ${paths.length} file(s)`);
  } catch (e) {
    console.error(`${bucket}: ERROR — ${e.message}`);
  }
}
console.log("Storage cleanup done.");
