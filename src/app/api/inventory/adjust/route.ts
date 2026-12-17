import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { adjustStockSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { adjustStock } from "@/services/inventory.service";

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "inventory",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = adjustStockSchema.parse(body);
    const result = await adjustStock(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(result, 200, "Stock adjusted");
  } catch (error) {
    return handleRouteError(error);
  }
}
