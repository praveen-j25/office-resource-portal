import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { Asset, AssetAssignment } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { updateAssetSchema } from "@/lib/validations/schemas";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { updateAssetLifecycle } from "@/services/asset.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "assets",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    await dbConnect();

    const asset = await Asset.findById(id)
      .populate("product", "name productCode")
      .populate("assignedEmployee", "firstName lastName employeeId email")
      .populate("department", "name code")
      .populate("warrantyRecord")
      .lean();

    if (!asset) return apiError("Asset not found", 404);

    if (
      auth.user!.role === "employee" &&
      String((asset.assignedEmployee as unknown as { _id?: unknown })?._id || "") !==
        auth.user!.id
    ) {
      return apiError("Access denied: you can only view your own assigned assets", 403);
    }

    const assignments = await AssetAssignment.find({ asset: asset._id })
      .populate("employee", "firstName lastName employeeId")
      .populate("assignedBy", "firstName lastName")
      .sort({ assignedDate: -1 })
      .lean();

    return apiSuccess({ asset, assignments });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "assets",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = updateAssetSchema.parse(body);

    const updated = await updateAssetLifecycle(id, validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(updated, 200, "Asset updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
