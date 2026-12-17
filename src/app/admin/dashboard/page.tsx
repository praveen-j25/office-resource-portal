import { requireRole } from "@/lib/auth/session";
import { AdminDashboardClient } from "@/components/dashboard/admin-dashboard-client";

export default async function AdminDashboardPage() {
  await requireRole(["admin"]);
  return <AdminDashboardClient />;
}
