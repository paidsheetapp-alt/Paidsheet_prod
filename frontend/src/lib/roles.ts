// Canonical role vocabulary. The product uses the brand names "Bachelor" and
// "Hustler"; we always pair them with the plain meaning on first/primary use so
// new users aren't confused. Keep every user-facing role label sourced here.

export type RoleId = "asker" | "doer" | "both";

/** Brand name only, e.g. "Bachelor". */
export const roleName = (role?: string | null): string => {
  if (role === "doer") return "Hustler";
  if (role === "both") return "Both";
  return "Bachelor"; // asker / default
};

/** Brand name + plain meaning, e.g. "Bachelor (asker)". Use where clarity matters. */
export const roleLabel = (role?: string | null): string => {
  if (role === "doer") return "Hustler (doer)";
  if (role === "both") return "Both";
  return "Bachelor (asker)";
};

export const BACHELOR_LABEL = "Bachelor (asker)";
export const HUSTLER_LABEL = "Hustler (doer)";
