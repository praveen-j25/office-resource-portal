import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";
import { listStockMovements } from "@/services/inventory.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "stock_movements",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const result = await listStockMovements({
      page: Number(sp.get("page") || 1),
      limit: Number(sp.get("limit") || 25),
      product: sp.get("product") || "",
      movementType: sp.get("movementType") || "",
    });

    return apiSuccess(result.data, 200, "Success", {
      pagination: result.pagination,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
