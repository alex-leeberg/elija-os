export type AdminPrimarySection = "live" | "plan" | "brain" | "settings";

export function resolveAdminPrimarySection(pathname: string): AdminPrimarySection | null {
  if (pathname === "/admin/live" || pathname.startsWith("/admin/live/")) return "live";
  if (
    pathname === "/admin/plan"
    || pathname.startsWith("/admin/plan/")
    || pathname === "/admin/queue"
    || pathname.startsWith("/admin/queue/")
    || pathname === "/admin/symbols"
    || pathname.startsWith("/admin/symbols/")
    || pathname === "/admin/templates"
    || pathname.startsWith("/admin/templates/")
  ) return "plan";
  if (
    pathname === "/admin/brain"
    || pathname.startsWith("/admin/brain/")
    || pathname === "/admin/bear"
    || pathname.startsWith("/admin/bear/")
    || pathname === "/admin/timeline"
    || pathname.startsWith("/admin/timeline/")
    || pathname === "/admin/history"
    || pathname.startsWith("/admin/history/")
    || pathname === "/admin/somatogram"
    || pathname.startsWith("/admin/somatogram/")
  ) return "brain";
  if (
    pathname === "/admin/settings"
    || pathname.startsWith("/admin/settings/")
    || pathname === "/admin/logbook"
    || pathname.startsWith("/admin/logbook/")
    || pathname === "/admin/nutrition"
    || pathname.startsWith("/admin/nutrition/")
    || pathname === "/admin/documents"
    || pathname.startsWith("/admin/documents/")
  ) return "settings";
  return null;
}

export function isPrimarySectionChange(from: string, to: string): boolean {
  const fromSection = resolveAdminPrimarySection(from);
  const toSection = resolveAdminPrimarySection(to);
  return Boolean(fromSection && toSection && fromSection !== toSection);
}