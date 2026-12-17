import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { isValidGSTIN } from "@/lib/utils";
import {
  getPurchaseDetail,
  updatePurchasePaymentOrStatus,
} from "@/services/purchase.service";

const patchPurchaseSchema = z.object({
  unitPriceRupees: z.coerce.number().min(0).optional(),
  discountRupees: z.coerce.number().min(0).optional(),
  gstType: z.enum(["cgst_sgst", "igst"]).optional(),
  gstRate: z.coerce.number().min(0).max(100).optional(),
  otherChargesRupees: z.coerce.number().min(0).optional(),
  vendorGstin: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || isValidGSTIN(v), { message: "Invalid Indian GSTIN format" }),
  partNumber: z.string().trim().max(60).optional().or(z.literal("")),
  invoiceNumber: z.string().trim().max(80).optional().or(z.literal("")),
  invoiceDate: z.string().optional().or(z.literal("")),
  warrantyMonths: z.coerce.number().int().min(0).max(240).optional(),
  warrantyStartDate: z.string().optional().or(z.literal("")),
  warrantyEndDate: z.string().optional().or(z.literal("")),
  warrantyNotes: z.string().trim().max(300).optional(),
  serialNumbers: z.array(z.string().trim().min(1)).optional(),
  paymentStatus: z.enum(["pending", "paid", "partially_paid", "failed"]).optional(),
  paidAmountRupees: z.coerce.number().min(0).optional(),
  paymentMethod: z.string().trim().max(50).optional(),
  paymentReference: z.string().trim().max(100).optional(),
  status: z
    .enum(["draft", "ordered", "partially_received", "received", "cancelled"])
    .optional(),
  remarks: z.string().trim().max(500).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "purchases",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const detail = await getPurchaseDetail(id);
    return apiSuccess(detail);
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
      resource: "purchases",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = patchPurchaseSchema.parse(body);

    const updated = await updatePurchasePaymentOrStatus(id, validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(updated, 200, "Purchase updated");
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeApi(req, {
    action: "delete",
    resource: "purchases",
  });
  if (auth.errorResponse) return auth.errorResponse;
  return apiError(
    "Financial purchase history cannot be deleted. Use status cancellation or correction entries.",
    403,
  );
}
