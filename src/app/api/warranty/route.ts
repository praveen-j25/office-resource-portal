import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { WarrantyRecord } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "warranty",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const status = req.nextUrl.searchParams.get("status") || "";
    const query: Record<string, unknown> = {};
    if (status) query.status = status;

    const records = await WarrantyRecord.find(query)
      .populate({
        path: "asset",
        populate: [
          { path: "product", select: "name productCode" },
          { path: "assignedEmployee", select: "firstName lastName employeeId" },
        ],
      })
      .sort({ warrantyEndDate: 1 })
      .lean();

    return apiSuccess(records);
  } catch (error) {
    return handleRouteError(error);
  }
}
