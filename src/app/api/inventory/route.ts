import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import {
  receiveStockSchema,
  issueStockSchema,
  adjustStockSchema,
} from "@/lib/validations/schemas";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import {
  listInventory,
  receiveStock,
  issueStock,
  adjustStock,
} from "@/services/inventory.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "inventory",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const items = await listInventory();
    return apiSuccess(items);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "inventory",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const { action, ...data } = body;
    const actor = {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    };

    if (action === "receive") {
      const result = await receiveStock(receiveStockSchema.parse(data), actor);
      return apiSuccess(result, 200, "Stock received");
    }
    if (action === "issue") {
      const result = await issueStock(issueStockSchema.parse(data), actor);
      return apiSuccess(result, 200, "Stock issued");
    }
    if (action === "adjust") {
      const result = await adjustStock(adjustStockSchema.parse(data), actor);
      return apiSuccess(result, 200, "Stock adjusted");
    }

    return apiError("Invalid inventory action", 400);
  } catch (error) {
    return handleRouteError(error);
  }
}
