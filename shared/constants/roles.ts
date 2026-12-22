export type UserRole =
  | "inspector"
  | "admin"
  | "Field Inspector"
  | "Supervisor"
  | "Admin"
  | "Maintenance"
  | "Viewer";

export const ALL_USER_ROLES: readonly UserRole[] = [
  "inspector",
  "admin",
  "Field Inspector",
  "Supervisor",
  "Admin",
  "Maintenance",
  "Viewer",
] as const;

export type CanonicalRole = "ADMIN" | "SUPERVISOR" | "INSPECTOR" | "MAINTENANCE" | "VIEWER";

export function normalizeRole(role?: string | null): CanonicalRole {
  const r = (role || "").trim().toLowerCase();
  if (r === "admin") return "ADMIN";
  if (r === "supervisor") return "SUPERVISOR";
  if (r === "maintenance") return "MAINTENANCE";
  if (r === "viewer") return "VIEWER";
  return "INSPECTOR";
}

export function hasAnyRole(userRole: string | undefined | null, allowed: CanonicalRole[]): boolean {
  const canonical = normalizeRole(userRole);
  if (canonical === "ADMIN") return true;
  return allowed.includes(canonical);
}
