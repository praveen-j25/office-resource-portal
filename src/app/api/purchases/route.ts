import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { createPurchaseSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import {
  createPurchaseRecord,
  listPurchases,
} from "@/services/purchase.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "purchases",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const result = await listPurchases({
      page: Number(sp.get("page") || 1),
      limit: Number(sp.get("limit") || 20),
      status: sp.get("status") || "",
      paymentStatus: sp.get("paymentStatus") || "",
      vendor: sp.get("vendor") || "",
      search: sp.get("search") || "",
    });

    return apiSuccess(result.data, 200, "Success", {
      pagination: result.pagination,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "purchases",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = createPurchaseSchema.parse(body);

    const created = await createPurchaseRecord(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(created, 201, "Purchase recorded");
  } catch (error) {
    return handleRouteError(error);
  }
}
