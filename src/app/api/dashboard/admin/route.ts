import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";
import { getAdminDashboardData } from "@/services/dashboard.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "dashboard",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const data = await getAdminDashboardData();
    return apiSuccess(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
