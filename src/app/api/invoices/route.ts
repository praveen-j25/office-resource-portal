import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { Invoice, Purchase } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { uploadPrivateInvoiceFile } from "@/lib/storage/cloudinary";
import { generateCode, rupeesToPaise } from "@/lib/utils";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";
import { notifyRoleUsers } from "@/lib/realtime/ably";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "invoices",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const invoices = await Invoice.find()
      .select("-fileData")
      .populate("purchase", "purchaseId grandTotal status")
      .populate("vendor", "companyName gstin")
      .populate("uploadedBy", "firstName lastName employeeId")
      .sort({ createdAt: -1 })
      .lean();

    return apiSuccess(invoices);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "invoices",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const formData = await req.formData();
    const purchaseId = String(formData.get("purchase") || "").trim();
    const vendorId = String(formData.get("vendor") || "").trim();
    const invoiceNumber = String(formData.get("invoiceNumber") || "").trim();
    const invoiceDateStr = String(formData.get("invoiceDate") || "").trim();
    const file = formData.get("file") as File | null;
    const amountRupees = Number(formData.get("amount") || 0);
    const gstAmountRupees = Number(formData.get("gstAmount") || 0);
    const status = String(formData.get("status") || "pending") as
      | "pending"
      | "paid"
      | "partial"
      | "overdue";

    if (!purchaseId || !invoiceNumber || !invoiceDateStr || !file) {
      return apiError(
        "Purchase, invoice number, invoice date, and file are required",
        400,
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return apiError("Invoice file size must not exceed 10 MB", 400);
    }
    if (file.type && !ALLOWED_MIME.has(file.type)) {
      return apiError("Only PDF, PNG, JPEG, or WEBP invoice files are allowed", 400);
    }

    await dbConnect();
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) return apiError("Related purchase not found", 404);

    const invoiceCode = generateCode("INV");
    const uploaded = await uploadPrivateInvoiceFile(file, invoiceCode);

    const invoice = await Invoice.create({
      invoiceId: invoiceCode,
      purchase: purchase._id,
      vendor: vendorId || purchase.vendor,
      invoiceNumber,
      invoiceDate: new Date(invoiceDateStr),
      fileUrl: uploaded.fileUrl,
      fileKey: uploaded.fileKey,
      originalName: uploaded.originalName,
      mimeType: uploaded.mimeType,
      size: uploaded.size,
      storageProvider: uploaded.storageProvider,
      fileData: uploaded.fileData,
      amount: rupeesToPaise(amountRupees),
      gstAmount: rupeesToPaise(gstAmountRupees),
      status,
      uploadedBy: auth.user!.id,
    });

    await Purchase.findByIdAndUpdate(purchase._id, {
      $set: {
        invoiceNumber,
        invoiceDate: new Date(invoiceDateStr),
        invoiceAttachment: uploaded.fileUrl,
      },
    });

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "INVOICE_UPLOADED",
      module: "invoices",
      recordId: invoice._id.toString(),
      recordModel: "Invoice",
      ipAddress: getClientIp(req),
      newValue: {
        invoiceId: invoice.invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        purchaseId: purchase.purchaseId,
      },
    });

    await notifyRoleUsers("super_admin", {
      type: "purchase_completed",
      title: "Invoice Uploaded",
      message: `Invoice ${invoice.invoiceNumber} uploaded for ${purchase.purchaseId}.`,
      data: { invoiceId: invoice._id.toString() },
      dashboardEvent: "invoice_uploaded",
    });

    const sanitized = await Invoice.findById(invoice._id)
      .select("-fileData")
      .populate("purchase", "purchaseId")
      .populate("vendor", "companyName gstin")
      .lean();

    return apiSuccess(sanitized, 201, "Invoice uploaded securely");
  } catch (error) {
    return handleRouteError(error);
  }
}
