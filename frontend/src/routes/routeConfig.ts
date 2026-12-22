export type NavKey =
  | "dashboard"
  | "new-inspection"
  | "inspections"
  | "workspace"
  | "offline-workspace"
  | "machines"
  | "scanner"
  | "evidence"
  | "sync"
  | "conflicts"
  | "history"
  | "reports"
  | "audit"
  | "admin";

export function getNavKeyFromPath(pathname: string): NavKey {
  const clean = pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  if (!clean || clean === "dashboard") return "dashboard";
  if (clean === "new-inspection") return "new-inspection";
  if (clean === "inspections") return "inspections";
  if (clean === "workspace") return "workspace";
  if (clean === "offline-workspace") return "offline-workspace";
  if (clean === "machines") return "machines";
  if (clean === "scanner") return "scanner";
  if (clean === "evidence") return "evidence";
  if (clean === "sync") return "sync";
  if (clean === "conflicts") return "conflicts";
  if (clean === "history") return "history";
  if (clean === "reports") return "reports";
  if (clean === "audit") return "audit";
  if (clean === "admin") return "admin";
  return "dashboard";
}
