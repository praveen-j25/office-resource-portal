import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { createEmployeeSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { createEmployeeUser, listUsers } from "@/services/user.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "users",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const result = await listUsers({
      page: Number(sp.get("page") || 1),
      limit: Number(sp.get("limit") || 20),
      search: sp.get("search") || "",
      department: sp.get("department") || "",
      role: sp.get("role") || "",
      isActive: sp.get("isActive"),
    });

    return apiSuccess(result.data, 200, "Success", {
      pagination: result.pagination,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "users",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = createEmployeeSchema.parse(body);

    const created = await createEmployeeUser(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(created, 201, "Employee profile created");
  } catch (error) {
    return handleRouteError(error);
  }
}
