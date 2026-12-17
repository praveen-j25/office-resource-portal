import PortalShell from "@/components/layout/portal-shell";
import { requireRole } from "@/lib/auth/session";

export const metadata = {
  title: "Admin Portal - Office Resource Portal",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["admin"]);

  return (
    <PortalShell role="admin" roleLabel="Administrator" user={user}>
      {children}
    </PortalShell>
  );
}
