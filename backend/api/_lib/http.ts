// Shared HTTP helpers for the PaidSheet serverless API.
// Files/folders under api/ prefixed with "_" are ignored by Vercel's router,
// so this module is importable by handlers without becoming an endpoint itself.

import type { VercelRequest, VercelResponse } from "@vercel/node";
import jwt from "jsonwebtoken";

// ── CORS ────────────────────────────────────────────────────────────────────
// The API is authorised by a Bearer JWT, not cookies, so CORS is not the real
// security boundary — but we still avoid a blanket "*" and reflect only known
// app origins. Capacitor WebViews send capacitor://localhost (iOS) or
// https://localhost / http://localhost (Android); dev uses Vite's localhost
// ports. Extra origins can be added via the ALLOWED_ORIGINS env (comma list).
const DEFAULT_ORIGINS = [
  "capacitor://localhost",
  "ionic://localhost",
  "http://localhost",
  "https://localhost",
  "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:3000",
];

function allowedOrigins(): string[] {
  const extra = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

/**
 * Apply CORS + common headers. Returns true if the request was a preflight
 * OPTIONS request that has already been answered (caller should return).
 */
export function applyCors(
  req: VercelRequest,
  res: VercelResponse,
  methods = "POST, OPTIONS"
): boolean {
  const origin = req.headers.origin;
  if (typeof origin === "string" && allowedOrigins().includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  // Native WebView requests often omit Origin entirely; those are allowed to
  // proceed (there is simply no ACAO header to set, which browsers don't need).
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return true;
  }
  return false;
}

// ── Error handling ───────────────────────────────────────────────────────────
// Never leak DB codes/hints, SMTP messages, stack traces, or env details to the
// client. Log the real detail server-side (visible in Vercel logs) and return a
// generic message keyed to the HTTP status.

/**
 * Log the true error detail server-side and send a safe generic message.
 * `detail` is anything (Error, Supabase error, string) — logged, never returned.
 */
export function fail(
  res: VercelResponse,
  status: number,
  clientMessage: string,
  detail?: unknown
): void {
  if (detail !== undefined) {
    // Structured so it's greppable in logs but never reaches the client.
    console.error(`[api:${status}] ${clientMessage}`, detail);
  }
  res.status(status).json({ error: clientMessage });
}

// ── Auth ─────────────────────────────────────────────────────────────────────
export type AuthOk = { ok: true; userId: string; email?: string };
export type AuthErr = { ok: false };

/**
 * Verify the Bearer token and return the userId. Reads the `userId` claim
 * (our own claim, present alongside the Supabase-compatible `sub`).
 */
export function requireAuth(req: VercelRequest): AuthOk | AuthErr {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return { ok: false };
  try {
    const decoded = jwt.verify(
      authHeader.slice(7),
      process.env.JWT_SECRET!
    ) as { userId?: string; sub?: string; email?: string };
    const userId = decoded.userId ?? decoded.sub;
    if (!userId) return { ok: false };
    return { ok: true, userId, email: decoded.email };
  } catch {
    return { ok: false };
  }
}

// ── Validation ───────────────────────────────────────────────────────────────
// Minimal, dependency-free validators. Each returns the cleaned value or throws
// ValidationError, which handlers convert to a 400 via validate().

export class ValidationError extends Error {}

export function requireBody(req: VercelRequest): Record<string, unknown> {
  const body = req.body;
  if (body == null || typeof body !== "object" || Array.isArray(body)) {
    throw new ValidationError("Invalid request body");
  }
  return body as Record<string, unknown>;
}

export function str(
  v: unknown,
  field: string,
  opts: { min?: number; max?: number; trim?: boolean } = {}
): string {
  if (typeof v !== "string") throw new ValidationError(`${field} is required`);
  const s = opts.trim === false ? v : v.trim();
  const min = opts.min ?? 1;
  const max = opts.max ?? 10000;
  if (s.length < min) throw new ValidationError(`${field} is required`);
  if (s.length > max) throw new ValidationError(`${field} is too long`);
  return s;
}

export function optionalStr(
  v: unknown,
  field: string,
  opts: { max?: number } = {}
): string | null {
  if (v == null || v === "") return null;
  return str(v, field, { min: 0, max: opts.max });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function email(v: unknown, domain?: string): string {
  const s = str(v, "Email", { max: 320 }).toLowerCase();
  if (!EMAIL_RE.test(s)) throw new ValidationError("Enter a valid email address");
  if (domain && !s.endsWith(domain)) {
    throw new ValidationError(`Only ${domain} emails are allowed`);
  }
  return s;
}

export function oneOf<T extends string>(
  v: unknown,
  field: string,
  allowed: readonly T[]
): T {
  const s = str(v, field);
  if (!(allowed as readonly string[]).includes(s)) {
    throw new ValidationError(`${field} is invalid`);
  }
  return s as T;
}

export function uuid(v: unknown, field: string): string {
  const s = str(v, field, { max: 64 });
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!re.test(s)) throw new ValidationError(`${field} is invalid`);
  return s;
}

/**
 * Run a validation function; on ValidationError, send a 400 and return null.
 * Usage: const v = validate(res, () => ({ email: email(body.email) })); if (!v) return;
 */
export function validate<T>(res: VercelResponse, fn: () => T): T | null {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ValidationError) {
      res.status(400).json({ error: e.message });
      return null;
    }
    throw e;
  }
}

// ── Client IP ────────────────────────────────────────────────────────────────
export function clientIp(req: VercelRequest): string {
  const xff = req.headers["x-forwarded-for"];
  const first = Array.isArray(xff) ? xff[0] : xff?.split(",")[0];
  return (first ?? req.socket.remoteAddress ?? "unknown").trim();
}
