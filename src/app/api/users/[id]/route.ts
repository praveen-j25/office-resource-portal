import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { updateEmployeeSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { getUserDetail, updateEmployeeUser } from "@/services/user.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "users",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const detail = await getUserDetail(id);
    return apiSuccess(detail);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "users",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = updateEmployeeSchema.parse(body);

    const updated = await updateEmployeeUser(id, validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(updated, 200, "Employee profile updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
