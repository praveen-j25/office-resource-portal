import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";
import { getRequestById } from "@/services/request.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "requests",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const request = await getRequestById(id, {
      id: auth.user!.id,
      role: auth.user!.role,
    });

    return apiSuccess(request);
  } catch (error) {
    return handleRouteError(error);
  }
}
