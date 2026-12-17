import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";
import { getEmployeeDashboardData } from "@/services/dashboard.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "dashboard",
      allowedRoles: ["employee"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const data = await getEmployeeDashboardData(auth.user!.id);
    return apiSuccess(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
