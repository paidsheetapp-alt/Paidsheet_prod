#!/usr/bin/env node
/**
 * project-context — prints the ONE correct PaidSheet configuration and flags any
 * drift between the canonical values (project.config.json) and the actual working
 * copy (git remotes, .vercel links, env files). Run at the start of a session so
 * you never act on a stale/wrong URL again.
 *
 *   npm run context      (or: node scripts/project-context.mjs)
 *
 * Exit code is non-zero if any conflict is detected.
 */
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(readFileSync(join(ROOT, "project.config.json"), "utf8"));

const ok = [];
const warn = [];
const info = [];

function sh(cmd) {
  try {
    return execSync(cmd, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}
function readEnvVar(file, key) {
  if (!existsSync(join(ROOT, file))) return null;
  const line = readFileSync(join(ROOT, file), "utf8")
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith(key + "="));
  return line ? line.slice(line.indexOf("=") + 1).trim() : null;
}

// 1. Git remotes ------------------------------------------------------------
const remotes = sh("git remote -v")
  .split("\n")
  .filter((l) => l.includes("(push)"))
  .map((l) => {
    const [name, url] = l.split(/\s+/);
    return { name, url };
  });
const origin = remotes.find((r) => r.name === "origin");
const norm = (u) => (u || "").replace(/\.git$/, "").toLowerCase();
if (!origin) {
  warn.push("No `origin` remote is set.");
} else if (norm(origin.url) === norm(cfg.repo.live)) {
  ok.push(`git origin → LIVE repo (${origin.url})`);
} else if (norm(origin.url) === norm(cfg.repo.abandoned)) {
  warn.push(`git origin points to the ABANDONED repo (${origin.url}). Fix: git remote set-url origin ${cfg.repo.live}`);
} else {
  warn.push(`git origin points somewhere unexpected (${origin.url}). Expected ${cfg.repo.live}`);
}
for (const r of remotes.filter((r) => r.name !== "origin")) {
  warn.push(`Extra remote "${r.name}" → ${r.url}. Remove to avoid confusion: git remote remove ${r.name}`);
}

// 2. Vercel links -----------------------------------------------------------
const backendVercel = join(ROOT, "backend", ".vercel", "project.json");
const rootVercel = join(ROOT, ".vercel", "project.json");
if (existsSync(backendVercel)) {
  const pj = JSON.parse(readFileSync(backendVercel, "utf8"));
  if (pj.projectId === cfg.vercel.projectId) ok.push(`backend/.vercel → ${pj.projectName} (correct project)`);
  else warn.push(`backend/.vercel projectId ${pj.projectId} != canonical ${cfg.vercel.projectId}`);
} else {
  warn.push(`backend/.vercel missing. Re-link: cd backend && vercel link`);
}
if (existsSync(rootVercel)) {
  warn.push(`Root .vercel exists — duplicate link. Deploy from "${cfg.vercel.deployDir}/" only; remove: rm -rf .vercel`);
}

// 3. Env files --------------------------------------------------------------
const feApi = readEnvVar(cfg.frontend.envFile, "VITE_API_URL");
const feSupa = readEnvVar(cfg.frontend.envFile, "VITE_SUPABASE_URL");
if (feApi === cfg.frontend.expectedApiUrl) ok.push(`${cfg.frontend.envFile} VITE_API_URL correct`);
else warn.push(`${cfg.frontend.envFile} VITE_API_URL=${feApi} (expected ${cfg.frontend.expectedApiUrl})`);
if (norm(feSupa) === norm(cfg.supabase.url)) ok.push(`${cfg.frontend.envFile} VITE_SUPABASE_URL correct`);
else warn.push(`${cfg.frontend.envFile} VITE_SUPABASE_URL=${feSupa} (expected ${cfg.supabase.url})`);
if (existsSync(join(ROOT, ".env"))) {
  warn.push(`Root .env exists but Vite loads ${cfg.frontend.envFile} (root: "${cfg.frontend.viteRoot}"). Root .env is unused/misleading — remove it: rm .env`);
}

// 4. Git state --------------------------------------------------------------
info.push(`branch: ${sh("git rev-parse --abbrev-ref HEAD")}`);
info.push(`last commit: ${sh("git log --oneline -1")}`);

// Report --------------------------------------------------------------------
console.log("\n╔ PaidSheet — canonical project context ═══════════════");
console.log(`  App        : ${cfg.app.name} (${cfg.app.appId})`);
console.log(`  Live repo  : ${cfg.repo.live}`);
console.log(`  Vercel     : ${cfg.vercel.projectName} → ${cfg.vercel.apiUrl}  (deploy from ${cfg.vercel.deployDir}/)`);
console.log(`  Supabase   : ${cfg.supabase.projectRef} → ${cfg.supabase.url}`);
console.log(`  Build env  : ${cfg.frontend.envFile}`);
console.log("╚════════════════════════════════════════════\n");
for (const l of info) console.log(`  • ${l}`);
console.log("");
for (const l of ok) console.log(`  ✓ ${l}`);
for (const l of warn) console.log(`  ⚠ ${l}`);
console.log("");
if (warn.length) {
  console.log(`${warn.length} conflict(s) detected — resolve the ⚠ items above.\n`);
  process.exit(1);
} else {
  console.log("No conflicts. Working copy matches the canonical config.\n");
}
