import PortalShell from "@/components/layout/portal-shell";
import { requireRole } from "@/lib/auth/session";

export const metadata = {
  title: "MD Portal - Office Resource Portal",
};

export default async function MDLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["super_admin"]);

  return (
    <PortalShell
      role="super_admin"
      roleLabel="Managing Director"
      user={user}
    >
      {children}
    </PortalShell>
  );
}
