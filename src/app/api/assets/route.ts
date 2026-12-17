import { NextRequest } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { createAssetSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { createAsset, listAssets } from "@/services/asset.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "assets",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const result = await listAssets(
      {
        page: Number(sp.get("page") || 1),
        limit: Number(sp.get("limit") || 20),
        status: sp.get("status") || "",
        warrantyStatus: sp.get("warrantyStatus") || "",
        search: sp.get("search") || "",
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
      resource: "assets",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = createAssetSchema.parse(body);

    const created = await createAsset(validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(created, 201, "IT Asset registered");
  } catch (error) {
    return handleRouteError(error);
  }
}
