import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/auth.config";
import dbConnect from "@/lib/db/mongodb";
import "@/models";
import User from "@/models/User";
import type { SessionUser, UserRole } from "@/lib/permissions/rbac";

export async function getSession() {
  return await getServerSession(authOptions);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  const sUser = session?.user as SessionUser | undefined;
  if (!sUser?.id) return null;

  await dbConnect();
  const dbUser = await User.findById(sUser.id)
    .select("isActive role department mustChangePassword firstName lastName")
    .populate("role", "name")
    .lean();

  if (!dbUser || !dbUser.isActive) {
    return null;
  }

  const liveRole = ((dbUser.role as unknown as { name?: string })?.name ||
    sUser.role) as UserRole;

  return {
    ...sUser,
    role: liveRole,
    department: dbUser.department?.toString() || sUser.department,
    firstName: dbUser.firstName || sUser.firstName,
    lastName: dbUser.lastName || sUser.lastName,
    isActive: dbUser.isActive,
    mustChangePassword: Boolean(dbUser.mustChangePassword),
  };
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireRole(
  allowedRoles: UserRole[],
): Promise<SessionUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    if (user.role === "super_admin") redirect("/md/dashboard");
    if (user.role === "admin") redirect("/admin/dashboard");
    if (user.role === "employee") redirect("/employee/dashboard");
    redirect("/login");
  }
  return user;
}
