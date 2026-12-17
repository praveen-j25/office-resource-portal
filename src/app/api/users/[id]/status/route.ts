import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { toggleEmployeeStatus } from "@/services/user.service";

const statusSchema = z.object({
  isActive: z.boolean(),
});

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
    const { isActive } = statusSchema.parse(body);

    const updated = await toggleEmployeeStatus(id, isActive, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(
      updated,
      200,
      isActive ? "Employee account activated" : "Employee account deactivated",
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
