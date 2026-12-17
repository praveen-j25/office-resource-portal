import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { updateRequestStatusSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { updateRequestStatus } from "@/services/request.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "requests",
      allowedRoles: ["admin", "employee"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = updateRequestStatusSchema.parse(body);

    const updated = await updateRequestStatus(id, validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(updated, 200, "Request status updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
