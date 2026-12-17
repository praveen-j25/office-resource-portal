import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { Vendor, Purchase, Invoice } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { vendorSchema } from "@/lib/validations/schemas";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "vendors",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    await dbConnect();
    const vendor = await Vendor.findById(id).lean();
    if (!vendor) return apiError("Vendor not found", 404);

    const [purchases, invoices] = await Promise.all([
      Purchase.find({ vendor: vendor._id })
        .populate("product", "name productCode")
        .sort({ purchaseDate: -1 })
        .lean(),
      Invoice.find({ vendor: vendor._id })
        .select("-fileData")
        .sort({ invoiceDate: -1 })
        .lean(),
    ]);

    return apiSuccess({ vendor, purchases, invoices });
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
      resource: "vendors",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = vendorSchema.partial().parse(body);

    await dbConnect();
    const updated = await Vendor.findByIdAndUpdate(
      id,
      {
        ...validated,
        ...(validated.gstin !== undefined
          ? { gstin: validated.gstin ? validated.gstin.toUpperCase() : undefined }
          : {}),
        ...(validated.email !== undefined
          ? { email: validated.email || undefined }
          : {}),
      },
      { new: true },
    ).lean();

    if (!updated) return apiError("Vendor not found", 404);

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "VENDOR_UPDATED",
      module: "vendors",
      recordId: String(id),
      recordModel: "Vendor",
      ipAddress: getClientIp(req),
      newValue: validated as Record<string, unknown>,
    });

    return apiSuccess(updated, 200, "Vendor updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
