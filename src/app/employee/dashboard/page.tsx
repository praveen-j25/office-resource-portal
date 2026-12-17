import { requireRole } from "@/lib/auth/session";
import { EmployeeDashboardClient } from "@/components/dashboard/employee-dashboard-client";

export default async function EmployeeDashboardPage() {
  const user = await requireRole(["employee"]);
  return <EmployeeDashboardClient userId={user.id} />;
}
