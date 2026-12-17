import PortalShell from "@/components/layout/portal-shell";
import { requireRole } from "@/lib/auth/session";

export const metadata = {
  title: "Employee Portal - Office Resource Portal",
};

export default async function EmployeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["employee"]);

  return (
    <PortalShell role="employee" roleLabel="Employee" user={user}>
      {children}
    </PortalShell>
  );
}
