import { NextRequest } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/db/mongodb";
import InventoryBatch from "@/models/InventoryBatch";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "inventory",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const filter = req.nextUrl.searchParams.get("filter") || "all";
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const query: Record<string, unknown> = {};
    if (filter === "expiring") {
      query.expiryDate = { $gte: now, $lte: thirtyDays };
    } else if (filter === "expired") {
      query.expiryDate = { $lt: now };
    } else if (filter === "blocked") {
      query.isBlocked = true;
    }

    const batches = await InventoryBatch.find(query)
      .populate("product", "name productCode unitOfMeasurement trackingType")
      .populate("supplier", "companyName")
      .sort({ expiryDate: 1, createdAt: -1 })
      .lean();

    return apiSuccess(batches);
  } catch (error) {
    return handleRouteError(error);
  }
}

const blockSchema = z.object({
  id: z.string(),
  isBlocked: z.boolean(),
  blockReason: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "inventory",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const { id, isBlocked, blockReason } = blockSchema.parse(body);

    await dbConnect();
    const updated = await InventoryBatch.findByIdAndUpdate(
      id,
      { isBlocked, blockReason },
      { new: true },
    ).lean();
    if (!updated) return apiError("Batch not found", 404);

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: isBlocked ? "BATCH_BLOCKED" : "BATCH_UNBLOCKED",
      module: "inventory",
      recordId: id,
      recordModel: "InventoryBatch",
      ipAddress: getClientIp(req),
      newValue: { isBlocked, blockReason },
    });

    return apiSuccess(updated, 200, "Batch status updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
