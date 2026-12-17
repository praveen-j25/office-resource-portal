import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth.config";
import dbConnect from "@/lib/db/mongodb";
import User from "@/models/User";
import { recordAuditLog } from "@/services/audit.service";
import { getClientIp } from "@/lib/security";

export type UserRole = "super_admin" | "admin" | "employee";

export type PermissionAction =
  | "create"
  | "read"
  | "update"
  | "delete"
  | "approve"
  | "purchase"
  | "issue"
  | "download";

export type PermissionResource =
  | "dashboard"
  | "users"
  | "departments"
  | "categories"
  | "products"
  | "requests"
  | "approvals"
  | "vendors"
  | "purchases"
  | "invoices"
  | "inventory"
  | "stock_movements"
  | "assets"
  | "warranty"
  | "reports"
  | "audit_logs"
  | "notifications"
  | "profile"
  | "settings";

const ADMIN_RESOURCES: Record<PermissionResource, PermissionAction[]> = {
  dashboard: ["read"],
  users: ["create", "read", "update"], // Cannot delete; cannot modify/create admin or super_admin (enforced in service)
  departments: ["create", "read", "update"],
  categories: ["create", "read", "update"],
  products: ["create", "read", "update"],
  requests: ["read", "update", "approve"],
  approvals: ["read", "approve"],
  vendors: ["create", "read", "update"],
  purchases: ["create", "read", "update", "purchase"], // No destructive delete; reversals only
  invoices: ["create", "read", "update", "download"], // No delete
  inventory: ["read", "update", "issue"],
  stock_movements: ["read"],
  assets: ["create", "read", "update", "issue"],
  warranty: ["create", "read", "update"],
  reports: ["read", "download", "create"],
  audit_logs: ["read"],
  notifications: ["read", "update"],
  profile: ["read", "update"],
  settings: ["read", "update"],
};

const MD_RESOURCES: Record<PermissionResource, PermissionAction[]> = {
  dashboard: ["read"],
  users: ["read"],
  departments: ["read"],
  categories: ["read"],
  products: ["read"],
  requests: ["read"],
  approvals: ["read"],
  vendors: ["read"],
  purchases: ["read"],
  invoices: ["read", "download"],
  inventory: ["read"],
  stock_movements: ["read"],
  assets: ["read"],
  warranty: ["read"],
  reports: ["read", "download"],
  audit_logs: ["read"],
  notifications: ["read", "update"], // MD can mark their own notification as read
  profile: ["read"],
  settings: [],
};

const EMPLOYEE_RESOURCES: Record<PermissionResource, PermissionAction[]> = {
  dashboard: ["read"],
  users: [],
  departments: ["read"],
  categories: ["read"],
  products: ["read"],
  requests: ["create", "read", "update"], // Only own requests (update limited to cancel own pending)
  approvals: [],
  vendors: [],
  purchases: [],
  invoices: [],
  inventory: [],
  stock_movements: [],
  assets: ["read"], // Only own assigned assets
  warranty: [],
  reports: [],
  audit_logs: [],
  notifications: ["read", "update"], // Only own notifications
  profile: ["read", "update"],
  settings: [],
};

export const PERMISSIONS_MATRIX: Record<
  UserRole,
  Record<PermissionResource, PermissionAction[]>
> = {
  super_admin: MD_RESOURCES,
  admin: ADMIN_RESOURCES,
  employee: EMPLOYEE_RESOURCES,
};

export function hasPermission(
  role: string | undefined,
  action: PermissionAction,
  resource: PermissionResource,
): boolean {
  if (!role || !(role in PERMISSIONS_MATRIX)) return false;
  const typedRole = role as UserRole;

  // Hard guard: MD (super_admin) is strictly read-only (view + report downloads + own notifications read)
  if (
    typedRole === "super_admin" &&
    action !== "read" &&
    action !== "download" &&
    !(resource === "notifications" && action === "update")
  ) {
    return false;
  }

  const allowedActions = PERMISSIONS_MATRIX[typedRole][resource] || [];
  return allowedActions.includes(action);
}

export interface SessionUser {
  id: string;
  employeeId: string;
  username: string;
  email: string;
  role: UserRole;
  roleId?: string;
  department?: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  mustChangePassword?: boolean;
}

export interface AuthResult {
  user?: SessionUser;
  errorResponse?: NextResponse;
}

export async function authorizeApi(
  req: NextRequest,
  options: {
    action: PermissionAction;
    resource: PermissionResource;
    allowedRoles?: UserRole[];
  },
): Promise<AuthResult> {
  const session = await getServerSession(authOptions);
  const sessionUser = session?.user as SessionUser | undefined;

  if (!session || !sessionUser?.id || !sessionUser?.role) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 },
      ),
    };
  }

  // Verify user is still active in DB
  await dbConnect();
  const dbUser = await User.findById(sessionUser.id)
    .select("isActive role department mustChangePassword")
    .populate("role", "name")
    .lean();

  if (!dbUser || !dbUser.isActive) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Account is deactivated or not found" },
        { status: 403 },
      ),
    };
  }

  const liveRole = ((dbUser.role as unknown as { name?: string })?.name ||
    sessionUser.role) as UserRole;

  // Enforce strict MD read-only rule across all HTTP mutating methods (except marking own notification read)
  const method = req.method.toUpperCase();
  if (
    liveRole === "super_admin" &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    !(options.resource === "notifications" && options.action === "update")
  ) {
    await recordAuditLog({
      userId: sessionUser.id,
      userRole: liveRole,
      action: "PERMISSION_DENIED",
      module: options.resource,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent") || undefined,
      success: false,
      errorMessage: `MD read-only enforcement blocked ${method} ${req.nextUrl.pathname}`,
    });
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Super Admin (MD) accounts have strict read-only access",
        },
        { status: 403 },
      ),
    };
  }

  if (options.allowedRoles && !options.allowedRoles.includes(liveRole)) {
    await recordAuditLog({
      userId: sessionUser.id,
      userRole: liveRole,
      action: "PERMISSION_DENIED",
      module: options.resource,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent") || undefined,
      success: false,
      errorMessage: `Role ${liveRole} not in allowed roles [${options.allowedRoles.join(", ")}]`,
    });
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Insufficient role permissions" },
        { status: 403 },
      ),
    };
  }

  if (!hasPermission(liveRole, options.action, options.resource)) {
    await recordAuditLog({
      userId: sessionUser.id,
      userRole: liveRole,
      action: "PERMISSION_DENIED",
      module: options.resource,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent") || undefined,
      success: false,
      errorMessage: `Role ${liveRole} lacks ${options.action} on ${options.resource}`,
    });
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: `Forbidden: cannot ${options.action} ${options.resource}`,
        },
        { status: 403 },
      ),
    };
  }

  return {
    user: {
      ...sessionUser,
      role: liveRole,
      department: dbUser.department?.toString() || sessionUser.department,
      isActive: dbUser.isActive,
      mustChangePassword: Boolean(dbUser.mustChangePassword),
    },
  };
}
