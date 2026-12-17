import { requireRole } from "@/lib/auth/session";
import { MDDashboardClient } from "@/components/dashboard/md-dashboard-client";

export default async function MDDashboardPage() {
  await requireRole(["super_admin"]);
  return <MDDashboardClient />;
}
