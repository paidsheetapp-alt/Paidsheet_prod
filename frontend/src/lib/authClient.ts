// Custom auth client — talks to our own Vercel API endpoints.
// Replaces Supabase Auth. Supabase is still used for DB + realtime.

const BASE = import.meta.env.VITE_API_URL ?? "";

const TOKEN_KEY = "ps_token";
const USER_KEY  = "ps_user";

export type AuthUser = {
  id: string;
  email: string;
  full_name: string | null;
  year: string | null;
  branch: string | null;
  bio: string | null;
  role: string | null;
  avatar_url: string | null;
  payment_qr_url: string | null;
};

// ── token helpers ──────────────────────────────────────────────
export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY);

export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);

export const clearToken = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

export const getCachedUser = (): AuthUser | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

// Emitted whenever the cached user changes (login verify, profile/role edit).
// Components subscribe via onUserChange to react instantly — no remount or
// network round-trip needed. This is what makes role switching feel immediate.
const USER_EVENT = "ps:user";

const cacheUser = (u: AuthUser) => {
  localStorage.setItem(USER_KEY, JSON.stringify(u));
  window.dispatchEvent(new CustomEvent(USER_EVENT, { detail: u }));
};

/**
 * Merge a partial patch into the cached user and broadcast it synchronously.
 * Use for optimistic edits (e.g. role switch) so the UI updates the same tick,
 * before any network write resolves.
 */
export const updateCachedUser = (patch: Partial<AuthUser>): AuthUser | null => {
  const cur = getCachedUser();
  if (!cur) return null;
  const next = { ...cur, ...patch };
  cacheUser(next);
  return next;
};

/** Subscribe to cached-user changes. Returns an unsubscribe function. */
export const onUserChange = (cb: (u: AuthUser) => void): (() => void) => {
  const handler = (e: Event) => cb((e as CustomEvent<AuthUser>).detail);
  window.addEventListener(USER_EVENT, handler);
  return () => window.removeEventListener(USER_EVENT, handler);
};

// ── API calls ──────────────────────────────────────────────────
export async function sendOtp(email: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch(`${BASE}/api/auth/send-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await r.json();
    if (!r.ok) return { ok: false, error: data.error ?? "Failed to send code" };
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error — check your connection" };
  }
}

export async function verifyOtp(
  email: string,
  code: string
): Promise<{ ok: boolean; token?: string; isNewUser?: boolean; error?: string }> {
  try {
    const r = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
    const data = await r.json();
    if (!r.ok) return { ok: false, error: data.error ?? "Invalid code" };
    setToken(data.token);
    return { ok: true, token: data.token, isNewUser: data.isNewUser };
  } catch {
    return { ok: false, error: "Network error — check your connection" };
  }
}

/**
 * The current user, fast. Returns the cached user instantly (no network) when
 * available — which is the case on every tab switch — and only hits the network
 * the first time, when the cache is still cold. This keeps navigation snappy.
 */
export async function currentUser(): Promise<AuthUser | null> {
  return getCachedUser() ?? (await fetchMe());
}

export async function fetchMe(): Promise<AuthUser | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const r = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      const data = await r.json();
      cacheUser(data.user);
      return data.user as AuthUser;
    }
    // ONLY a definitive auth rejection ends the session. The server returns 401
    // (or 403) when the token is genuinely invalid/expired — that's the one case
    // where we sign the user out. Everything else (500/502/503 cold-start or
    // gateway errors, 429 rate-limits, etc.) is transient: keep the user signed
    // in and fall back to their cached profile so a flaky request never logs
    // them out. The session persists until they explicitly sign out.
    if (r.status === 401 || r.status === 403) {
      clearToken();
      return null;
    }
    return getCachedUser();
  } catch {
    // Network error / offline — never log out over this; use the cached user.
    return getCachedUser();
  }
}

export async function updateProfile(params: {
  full_name: string;
  year: string;
  branch: string;
  bio?: string;
  role: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = getToken();
  if (!token) return { ok: false, error: "Not authenticated" };
  try {
    const r = await fetch(`${BASE}/api/auth/update-profile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const data = await r.json();
    if (!r.ok) return { ok: false, error: data.error ?? "Failed to save profile" };
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error" };
  }
}

export function signOut() {
  clearToken();
}
