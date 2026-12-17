import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { issueStockSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { issueStock } from "@/services/inventory.service";

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "issue",
      resource: "inventory",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = issueStockSchema.parse(body);
    const result = await issueStock(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(result, 200, "Stock issued");
  } catch (error) {
    return handleRouteError(error);
  }
}
