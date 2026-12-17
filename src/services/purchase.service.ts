import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import {
  Purchase,
  PurchaseItem,
  Request,
  Vendor,
  Product,
  Invoice,
} from "@/models";
import { generateCode, isValidGSTIN, rupeesToPaise } from "@/lib/utils";
import { recordAuditLog } from "./audit.service";
import { ServiceError } from "./user.service";
import { notifyRoleUsers } from "@/lib/realtime/ably";
import { createPurchaseSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

export function calculateGstTotalsPaise(params: {
  quantity: number;
  unitPriceRupees: number;
  discountRupees: number;
  gstType: "cgst_sgst" | "igst";
  gstRate: number;
  otherChargesRupees: number;
}) {
  const unitPrice = rupeesToPaise(params.unitPriceRupees);
  const gross = unitPrice * params.quantity;
  const discount = Math.min(rupeesToPaise(params.discountRupees || 0), gross);
  const taxableAmount = gross - discount;

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  const totalGst = Math.round((taxableAmount * params.gstRate) / 100);
  if (params.gstType === "cgst_sgst") {
    cgstAmount = Math.floor(totalGst / 2);
    sgstAmount = totalGst - cgstAmount;
  } else {
    igstAmount = totalGst;
  }

  const otherCharges = rupeesToPaise(params.otherChargesRupees || 0);
  const grandTotal =
    taxableAmount + cgstAmount + sgstAmount + igstAmount + otherCharges;

  return {
    unitPrice,
    discount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    otherCharges,
    grandTotal,
  };
}

export async function listPurchases(params: {
  page?: number;
  limit?: number;
  status?: string;
  paymentStatus?: string;
  vendor?: string;
  search?: string;
}) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};

  if (params.status) query.status = params.status;
  if (params.paymentStatus) query.paymentStatus = params.paymentStatus;
  if (params.vendor) query.vendor = params.vendor;
  if (params.search) {
    const regex = { $regex: params.search.trim(), $options: "i" };
    query.$or = [
      { purchaseId: regex },
      { invoiceNumber: regex },
      { partNumber: regex },
      { vendorGstin: regex },
    ];
  }

  const [purchases, total] = await Promise.all([
    Purchase.find(query)
      .populate("vendor", "companyName vendorId gstin contactPerson")
      .populate("product", "name productCode partNumber trackingType unitOfMeasurement")
      .populate("request", "requestId status")
      .populate("department", "name code")
      .populate("createdBy", "firstName lastName employeeId")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ purchaseDate: -1, createdAt: -1 })
      .lean(),
    Purchase.countDocuments(query),
  ]);

  return {
    data: purchases,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function resolveWarrantyEndDate(
  startDate?: Date,
  endDateInput?: string,
  months?: number,
): Date | undefined {
  if (endDateInput) return new Date(endDateInput);
  if (startDate && months && months > 0) {
    const d = new Date(startDate);
    d.setMonth(d.getMonth() + months);
    return d;
  }
  return undefined;
}

export async function createPurchaseRecord(
  input: z.infer<typeof createPurchaseSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();

  const [vendor, product] = await Promise.all([
    Vendor.findById(input.vendor).lean(),
    Product.findById(input.product).lean(),
  ]);

  if (!vendor || !vendor.isActive) {
    throw new ServiceError("Vendor not found or inactive", 404);
  }
  if (!product) {
    throw new ServiceError("Product not found", 404);
  }

  let linkedRequest = null;
  if (input.request) {
    linkedRequest = await Request.findById(input.request);
    if (!linkedRequest) {
      throw new ServiceError("Related request not found", 404);
    }
    if (
      !["approved", "purchase_pending", "purchase_in_progress"].includes(
        linkedRequest.status,
      )
    ) {
      throw new ServiceError(
        `Request ${linkedRequest.requestId} must be approved before creating a purchase`,
        400,
      );
    }
  }

  const totals = calculateGstTotalsPaise({
    quantity: input.quantity,
    unitPriceRupees: input.unitPriceRupees,
    discountRupees: input.discountRupees,
    gstType: input.gstType,
    gstRate: input.gstRate,
    otherChargesRupees: input.otherChargesRupees,
  });

  let paidAmount =
    input.paidAmountRupees !== undefined
      ? rupeesToPaise(input.paidAmountRupees)
      : input.paymentStatus === "paid"
        ? totals.grandTotal
        : 0;
  if (paidAmount > totals.grandTotal) paidAmount = totals.grandTotal;

  const resolvedGstin = (input.vendorGstin || vendor.gstin || "").trim().toUpperCase() || undefined;
  if (resolvedGstin && !isValidGSTIN(resolvedGstin)) {
    throw new ServiceError("Invalid vendor GSTIN format", 400);
  }

  const resolvedPartNumber =
    (input.partNumber || product.partNumber || product.productCode || "")
      .trim()
      .toUpperCase() || undefined;

  const purchaseDate = input.purchaseDate ? new Date(input.purchaseDate) : new Date();
  const warrantyStart = input.warrantyStartDate
    ? new Date(input.warrantyStartDate)
    : input.warrantyMonths && input.warrantyMonths > 0
      ? purchaseDate
      : undefined;
  const warrantyEnd = resolveWarrantyEndDate(
    warrantyStart,
    input.warrantyEndDate,
    input.warrantyMonths,
  );

  const session = await mongoose.startSession();
  let createdPurchaseId = "";

  try {
    await session.withTransaction(async () => {
      const [purchase] = await Purchase.create(
        [
          {
            purchaseId: generateCode("PO"),
            request: linkedRequest?._id,
            purchaseJustification: input.purchaseJustification || undefined,
            department:
              input.department || linkedRequest?.department || undefined,
            vendor: vendor._id,
            vendorGstin: resolvedGstin,
            product: product._id,
            partNumber: resolvedPartNumber,
            quantity: input.quantity,
            receivedQuantity: 0,
            ...totals,
            gstType: input.gstType,
            gstRate: input.gstRate,
            paidAmount,
            paymentStatus: input.paymentStatus,
            paymentMethod: input.paymentMethod,
            paymentReference: input.paymentReference,
            invoiceNumber: input.invoiceNumber,
            invoiceDate: input.invoiceDate
              ? new Date(input.invoiceDate)
              : undefined,
            purchaseDate,
            warrantyMonths: input.warrantyMonths,
            warrantyStartDate: warrantyStart,
            warrantyEndDate: warrantyEnd,
            warrantyNotes: input.warrantyNotes,
            serialNumbers: input.serialNumbers || [],
            status: input.status,
            remarks: input.remarks,
            createdBy: actor.id,
          },
        ],
        { session },
      );

      await PurchaseItem.create(
        [
          {
            purchase: purchase._id,
            product: product._id,
            quantity: input.quantity,
            unitPrice: totals.unitPrice,
            total: totals.taxableAmount,
            receivedQuantity: 0,
          },
        ],
        { session },
      );

      if (linkedRequest) {
        linkedRequest.status = "purchase_in_progress";
        linkedRequest.purchase = purchase._id as mongoose.Types.ObjectId;
        linkedRequest.statusHistory.push({
          status: "purchase_in_progress",
          changedBy: new mongoose.Types.ObjectId(actor.id),
          changedAt: new Date(),
          remarks: `Linked to Purchase ${purchase.purchaseId}`,
        });
        await linkedRequest.save({ session });
      }

      createdPurchaseId = purchase._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "PURCHASE_CREATED",
    module: "purchases",
    recordId: createdPurchaseId,
    recordModel: "Purchase",
    ipAddress: actor.ipAddress,
    newValue: {
      product: product.name,
      partNumber: resolvedPartNumber,
      vendor: vendor.companyName,
      vendorGstin: resolvedGstin,
      quantity: input.quantity,
      grandTotalPaise: totals.grandTotal,
      warrantyEndDate: warrantyEnd?.toISOString(),
      paymentStatus: input.paymentStatus,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "purchase_completed",
    title: "New Purchase Recorded",
    message: `Purchase for ${input.quantity} × ${product.name} (${resolvedPartNumber || product.productCode}) from ${vendor.companyName} recorded.`,
    data: { purchaseId: createdPurchaseId, grandTotalPaise: totals.grandTotal },
    dashboardEvent: "purchase_created",
  });

  return await getPurchaseDetail(createdPurchaseId);
}

export async function getPurchaseDetail(id: string) {
  await dbConnect();
  const purchase = await Purchase.findById(id)
    .populate("vendor", "companyName vendorId gstin contactPerson phone email")
    .populate("product", "name productCode partNumber unitOfMeasurement trackingType")
    .populate("request", "requestId status")
    .populate("department", "name code")
    .populate("createdBy", "firstName lastName employeeId")
    .lean();
  if (!purchase) throw new ServiceError("Purchase not found", 404);

  const [items, invoices] = await Promise.all([
    PurchaseItem.find({ purchase: purchase._id })
      .populate("product", "name productCode partNumber")
      .lean(),
    Invoice.find({ purchase: purchase._id })
      .select("-fileData")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  return { purchase, items, invoices };
}

export async function updatePurchasePaymentOrStatus(
  id: string,
  updates: {
    unitPriceRupees?: number;
    discountRupees?: number;
    gstType?: "cgst_sgst" | "igst";
    gstRate?: number;
    otherChargesRupees?: number;
    vendorGstin?: string;
    partNumber?: string;
    invoiceNumber?: string;
    invoiceDate?: string;
    warrantyMonths?: number;
    warrantyStartDate?: string;
    warrantyEndDate?: string;
    warrantyNotes?: string;
    serialNumbers?: string[];
    paymentStatus?: "pending" | "paid" | "partially_paid" | "failed";
    paidAmountRupees?: number;
    paymentMethod?: string;
    paymentReference?: string;
    status?: "draft" | "ordered" | "partially_received" | "received" | "cancelled";
    remarks?: string;
  },
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const purchase = await Purchase.findById(id);
  if (!purchase) throw new ServiceError("Purchase not found", 404);

  const prev = {
    grandTotal: purchase.grandTotal,
    paymentStatus: purchase.paymentStatus,
    paidAmount: purchase.paidAmount,
    status: purchase.status,
    invoiceNumber: purchase.invoiceNumber,
    partNumber: purchase.partNumber,
    vendorGstin: purchase.vendorGstin,
  };

  // Recalculate bill amount / GST if any financial inputs were modified
  if (
    updates.unitPriceRupees !== undefined ||
    updates.discountRupees !== undefined ||
    updates.gstType !== undefined ||
    updates.gstRate !== undefined ||
    updates.otherChargesRupees !== undefined
  ) {
    const totals = calculateGstTotalsPaise({
      quantity: purchase.quantity,
      unitPriceRupees:
        updates.unitPriceRupees !== undefined
          ? updates.unitPriceRupees
          : purchase.unitPrice / 100,
      discountRupees:
        updates.discountRupees !== undefined
          ? updates.discountRupees
          : purchase.discount / 100,
      gstType: updates.gstType || purchase.gstType,
      gstRate:
        updates.gstRate !== undefined ? updates.gstRate : purchase.gstRate,
      otherChargesRupees:
        updates.otherChargesRupees !== undefined
          ? updates.otherChargesRupees
          : purchase.otherCharges / 100,
    });
    purchase.unitPrice = totals.unitPrice;
    purchase.discount = totals.discount;
    purchase.taxableAmount = totals.taxableAmount;
    purchase.cgstAmount = totals.cgstAmount;
    purchase.sgstAmount = totals.sgstAmount;
    purchase.igstAmount = totals.igstAmount;
    purchase.otherCharges = totals.otherCharges;
    purchase.grandTotal = totals.grandTotal;
    if (updates.gstType) purchase.gstType = updates.gstType;
    if (updates.gstRate !== undefined) purchase.gstRate = updates.gstRate;
  }

  if (updates.vendorGstin !== undefined) {
    const gstin = updates.vendorGstin.trim().toUpperCase();
    if (gstin && !isValidGSTIN(gstin)) {
      throw new ServiceError("Invalid vendor GSTIN format", 400);
    }
    purchase.vendorGstin = gstin || undefined;
  }
  if (updates.partNumber !== undefined) {
    purchase.partNumber = updates.partNumber.trim().toUpperCase() || undefined;
  }
  if (updates.invoiceNumber !== undefined) {
    purchase.invoiceNumber = updates.invoiceNumber.trim() || undefined;
  }
  if (updates.invoiceDate !== undefined) {
    purchase.invoiceDate = updates.invoiceDate
      ? new Date(updates.invoiceDate)
      : undefined;
  }
  if (updates.warrantyMonths !== undefined) {
    purchase.warrantyMonths = updates.warrantyMonths;
  }
  if (updates.warrantyStartDate !== undefined) {
    purchase.warrantyStartDate = updates.warrantyStartDate
      ? new Date(updates.warrantyStartDate)
      : undefined;
  }
  if (updates.warrantyEndDate !== undefined || updates.warrantyMonths !== undefined) {
    purchase.warrantyEndDate = resolveWarrantyEndDate(
      purchase.warrantyStartDate,
      updates.warrantyEndDate,
      purchase.warrantyMonths,
    );
  }
  if (updates.warrantyNotes !== undefined) {
    purchase.warrantyNotes = updates.warrantyNotes;
  }
  if (updates.serialNumbers !== undefined) {
    purchase.serialNumbers = updates.serialNumbers;
  }

  if (updates.paymentStatus) purchase.paymentStatus = updates.paymentStatus;
  if (updates.paidAmountRupees !== undefined) {
    purchase.paidAmount = Math.min(
      rupeesToPaise(updates.paidAmountRupees),
      purchase.grandTotal,
    );
  } else if (updates.paymentStatus === "paid") {
    purchase.paidAmount = purchase.grandTotal;
  }
  if (updates.paymentMethod !== undefined)
    purchase.paymentMethod = updates.paymentMethod;
  if (updates.paymentReference !== undefined)
    purchase.paymentReference = updates.paymentReference;
  if (updates.status) purchase.status = updates.status;
  if (updates.remarks !== undefined) purchase.remarks = updates.remarks;

  await purchase.save();

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "PURCHASE_UPDATED",
    module: "purchases",
    recordId: purchase._id.toString(),
    recordModel: "Purchase",
    ipAddress: actor.ipAddress,
    previousValue: prev,
    newValue: {
      grandTotal: purchase.grandTotal,
      paymentStatus: purchase.paymentStatus,
      paidAmount: purchase.paidAmount,
      status: purchase.status,
      invoiceNumber: purchase.invoiceNumber,
      partNumber: purchase.partNumber,
      vendorGstin: purchase.vendorGstin,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "purchase_completed",
    title: `Purchase ${purchase.purchaseId} Updated`,
    message: `Bill: ₹${(purchase.grandTotal / 100).toFixed(2)}, Part#: ${purchase.partNumber || "—"}, Payment: ${purchase.paymentStatus}`,
    data: { purchaseId: purchase._id.toString() },
    dashboardEvent: "purchase_updated",
  });

  return await getPurchaseDetail(purchase._id.toString());
}
