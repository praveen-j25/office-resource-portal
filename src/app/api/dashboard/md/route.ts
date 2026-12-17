import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";
import { getMDDashboardData } from "@/services/dashboard.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "dashboard",
      allowedRoles: ["super_admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const data = await getMDDashboardData();
    return apiSuccess(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
