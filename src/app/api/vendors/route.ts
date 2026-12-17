import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { Vendor, Purchase } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { vendorSchema } from "@/lib/validations/schemas";
import { generateCode } from "@/lib/utils";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "vendors",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const search = req.nextUrl.searchParams.get("search") || "";
    const query: Record<string, unknown> = {};
    if (search) {
      const regex = { $regex: search.trim(), $options: "i" };
      query.$or = [{ companyName: regex }, { vendorId: regex }, { gstin: regex }];
    }

    const vendors = await Vendor.find(query).sort({ createdAt: -1 }).lean();

    // Attach purchase count & total expenditure per vendor
    const spendStats = await Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: "$vendor",
          totalPurchases: { $sum: 1 },
          totalSpentPaise: { $sum: "$grandTotal" },
        },
      },
    ]);
    const statsMap = new Map(
      spendStats.map((s) => [String(s._id), s]),
    );

    const enriched = vendors.map((v) => {
      const s = statsMap.get(String(v._id));
      return {
        ...v,
        totalPurchases: s?.totalPurchases || 0,
        totalSpentPaise: s?.totalSpentPaise || 0,
      };
    });

    return apiSuccess(enriched);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "vendors",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = vendorSchema.parse(body);

    await dbConnect();
    const vendor = await Vendor.create({
      ...validated,
      gstin: validated.gstin ? validated.gstin.toUpperCase() : undefined,
      email: validated.email || undefined,
      vendorId: generateCode("VND"),
    });

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "VENDOR_CREATED",
      module: "vendors",
      recordId: vendor._id.toString(),
      recordModel: "Vendor",
      ipAddress: getClientIp(req),
      newValue: { companyName: vendor.companyName, gstin: vendor.gstin },
    });

    return apiSuccess(vendor, 201, "Vendor created");
  } catch (error) {
    return handleRouteError(error);
  }
}
