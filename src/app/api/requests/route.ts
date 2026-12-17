import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { createRequestSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import {
  createProductRequest,
  listRequests,
} from "@/services/request.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "requests",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const result = await listRequests(
      {
        page: Number(sp.get("page") || 1),
        limit: Number(sp.get("limit") || 20),
        status: sp.get("status") || "",
        department: sp.get("department") || "",
        product: sp.get("product") || "",
        search: sp.get("search") || "",
        from: sp.get("from") || "",
        to: sp.get("to") || "",
      },
      { id: auth.user!.id, role: auth.user!.role },
    );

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
      resource: "requests",
      allowedRoles: ["employee"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = createRequestSchema.parse(body);

    const created = await createProductRequest(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(created, 201, "Product request submitted");
  } catch (error) {
    return handleRouteError(error);
  }
}
