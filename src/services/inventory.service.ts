import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import {
  Inventory,
  InventoryBatch,
  StockMovement,
  Product,
  Purchase,
  Request,
  Asset,
  WarrantyRecord,
} from "@/models";
import { generateCode } from "@/lib/utils";
import { recordAuditLog } from "./audit.service";
import { ServiceError } from "./user.service";
import { notifyRoleUsers } from "@/lib/realtime/ably";
import {
  receiveStockSchema,
  issueStockSchema,
  adjustStockSchema,
} from "@/lib/validations/schemas";
import type { z } from "zod";

function computeAvailable(inv: {
  openingStock: number;
  receivedStock: number;
  returnedStock: number;
  issuedStock: number;
  damagedStock: number;
  adjustmentStock: number;
}) {
  return (
    (inv.openingStock || 0) +
    (inv.receivedStock || 0) +
    (inv.returnedStock || 0) -
    (inv.issuedStock || 0) -
    (inv.damagedStock || 0) +
    (inv.adjustmentStock || 0)
  );
}

async function checkAndAlertLowStock(
  productId: mongoose.Types.ObjectId,
  availableStock: number,
) {
  const product = await Product.findById(productId)
    .select("name productCode minimumStockLevel reorderLevel")
    .lean();
  if (!product) return;

  if (availableStock <= product.minimumStockLevel) {
    const dayKey = new Date().toISOString().slice(0, 10);
    const dedupKey = `low-stock:${product._id.toString()}:${dayKey}`;
    await Promise.all([
      notifyRoleUsers("admin", {
        type: "low_stock",
        title: "Low Stock Alert",
        message: `${product.name} (${product.productCode}) is at ${availableStock} units (min: ${product.minimumStockLevel}).`,
        data: { productId: product._id.toString(), availableStock },
        dedupKey,
        dashboardEvent: "low_stock",
      }),
      notifyRoleUsers("super_admin", {
        type: "low_stock",
        title: "Low Stock Alert",
        message: `${product.name} (${product.productCode}) is at ${availableStock} units (min: ${product.minimumStockLevel}).`,
        data: { productId: product._id.toString(), availableStock },
        dedupKey,
        dashboardEvent: "low_stock",
      }),
    ]);
  }
}

export async function listInventory() {
  await dbConnect();
  const items = await Inventory.find()
    .populate({
      path: "product",
      select: "productId name productCode category unitOfMeasurement minimumStockLevel reorderLevel trackingType isActive",
      populate: { path: "category", select: "name code" },
    })
    .sort({ updatedAt: -1 })
    .lean();
  return items;
}

export async function listStockMovements(params: {
  page?: number;
  limit?: number;
  product?: string;
  movementType?: string;
}) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};
  if (params.product) query.product = params.product;
  if (params.movementType) query.movementType = params.movementType;

  const [movements, total] = await Promise.all([
    StockMovement.find(query)
      .populate("product", "name productCode unitOfMeasurement")
      .populate("performedBy", "firstName lastName employeeId")
      .sort({ performedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(query),
  ]);

  return {
    data: movements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function receiveStock(
  input: z.infer<typeof receiveStockSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const product = await Product.findById(input.product).lean();
  if (!product) throw new ServiceError("Product not found", 404);

  const session = await mongoose.startSession();
  let newAvailable = 0;
  let movementId = "";

  try {
    await session.withTransaction(async () => {
      let inv = await Inventory.findOne({ product: product._id }).session(session);
      if (!inv) {
        [inv] = await Inventory.create(
          [{ product: product._id, openingStock: 0, availableStock: 0 }],
          { session },
        );
      }

      const prevQty = inv.availableStock;
      inv.receivedStock += input.quantity;
      inv.availableStock = computeAvailable(inv);
      newAvailable = inv.availableStock;
      await inv.save({ session });

      if (input.batchNumber) {
        const expiryDate = input.expiryDate ? new Date(input.expiryDate) : undefined;
        const isExpired = expiryDate ? expiryDate < new Date() : false;
        await InventoryBatch.findOneAndUpdate(
          { product: product._id, batchNumber: input.batchNumber },
          {
            $inc: { quantity: input.quantity },
            $setOnInsert: {
              manufacturingDate: input.manufacturingDate
                ? new Date(input.manufacturingDate)
                : undefined,
              expiryDate,
              supplier: input.supplier || undefined,
              purchaseReference: input.purchaseId || undefined,
              receivedDate: new Date(),
              isBlocked: isExpired,
              blockReason: isExpired ? "Received past expiry date" : undefined,
            },
          },
          { upsert: true, new: true, session },
        );
      }

      if (input.purchaseId) {
        const purchase = await Purchase.findById(input.purchaseId).session(session);
        if (purchase) {
          purchase.receivedQuantity = (purchase.receivedQuantity || 0) + input.quantity;
          purchase.status =
            purchase.receivedQuantity >= purchase.quantity
              ? "received"
              : "partially_received";
          await purchase.save({ session });

          // Auto-register fixed assets + warranty records if fixed_asset product and warranty/serials present
          if (product.trackingType === "fixed_asset") {
            const existingAssetCount = await Asset.countDocuments({
              invoiceReference: purchase.invoiceNumber || purchase.purchaseId,
              product: product._id,
            }).session(session);

            if (existingAssetCount === 0) {
              const serialList =
                purchase.serialNumbers && purchase.serialNumbers.length > 0
                  ? purchase.serialNumbers.slice(0, input.quantity)
                  : Array.from({ length: input.quantity }).map(
                      (_, idx) => `${purchase.purchaseId}-SN-${idx + 1}`,
                    );

              const wStart = purchase.warrantyStartDate || purchase.purchaseDate;
              const wEnd = purchase.warrantyEndDate;
              const now = new Date();
              const sixtyDays = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
              const wStatus = !wEnd
                ? "active"
                : wEnd < now
                  ? "expired"
                  : wEnd <= sixtyDays
                    ? "expiring_soon"
                    : "active";

              for (const sn of serialList) {
                const dup = await Asset.findOne({ serialNumber: sn }).session(session);
                if (dup) continue;
                const [asset] = await Asset.create(
                  [
                    {
                      assetId: generateCode("AST"),
                      product: product._id,
                      serialNumber: sn,
                      partNumber: purchase.partNumber || product.partNumber,
                      brand: product.brand,
                      purchaseDate: purchase.purchaseDate,
                      purchaseCost: purchase.unitPrice,
                      invoiceReference: purchase.invoiceNumber || purchase.purchaseId,
                      warrantyStartDate: wStart,
                      warrantyEndDate: wEnd,
                      warrantyStatus: wStatus,
                      department: purchase.department,
                      condition: "new",
                      status: "available",
                      createdBy: actor.id,
                    },
                  ],
                  { session },
                );
                if (wEnd) {
                  const [wr] = await WarrantyRecord.create(
                    [
                      {
                        asset: asset._id,
                        warrantyStartDate: wStart,
                        warrantyEndDate: wEnd,
                        status: wStatus,
                        repairHistory: [],
                      },
                    ],
                    { session },
                  );
                  asset.warrantyRecord = wr._id as mongoose.Types.ObjectId;
                  await asset.save({ session });
                }
              }
            }
          }

          if (purchase.request) {
            await Request.findByIdAndUpdate(
              purchase.request,
              {
                $set: { status: "ready_for_issue" },
                $push: {
                  statusHistory: {
                    status: "ready_for_issue",
                    changedBy: actor.id,
                    changedAt: new Date(),
                    remarks: `Goods received for ${purchase.purchaseId}`,
                  },
                },
              },
              { session },
            );
          }
        }
      }

      const [mov] = await StockMovement.create(
        [
          {
            movementId: generateCode("MOV"),
            product: product._id,
            movementType: "received",
            quantity: input.quantity,
            previousQuantity: prevQty,
            newQuantity: newAvailable,
            referenceId: input.purchaseId || undefined,
            referenceModel: input.purchaseId ? "Purchase" : undefined,
            performedBy: actor.id,
            remarks: input.remarks || "Stock received",
          },
        ],
        { session },
      );
      movementId = mov._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "STOCK_RECEIVED",
    module: "inventory",
    recordId: movementId,
    recordModel: "StockMovement",
    ipAddress: actor.ipAddress,
    newValue: {
      product: product.name,
      quantity: input.quantity,
      newAvailable,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "stock_received",
    title: "Stock Received",
    message: `Received ${input.quantity} ${product.unitOfMeasurement} of ${product.name}. Available: ${newAvailable}.`,
    data: { productId: product._id.toString(), newAvailable },
    dashboardEvent: "stock_received",
  });

  return { productId: product._id.toString(), availableStock: newAvailable };
}

export async function issueStock(
  input: z.infer<typeof issueStockSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const product = await Product.findById(input.product).lean();
  if (!product) throw new ServiceError("Product not found", 404);

  const session = await mongoose.startSession();
  let newAvailable = 0;
  let movementId = "";

  try {
    await session.withTransaction(async () => {
      const inv = await Inventory.findOne({ product: product._id }).session(session);
      if (!inv || inv.availableStock < input.quantity) {
        throw new ServiceError(
          `Insufficient stock for ${product.name}. Available: ${inv?.availableStock ?? 0}`,
          400,
        );
      }

      // If batch is selected, prevent expired or blocked batch issue
      if (input.batchId) {
        const batch = await InventoryBatch.findById(input.batchId).session(session);
        if (!batch || batch.product.toString() !== product._id.toString()) {
          throw new ServiceError("Invalid inventory batch", 400);
        }
        if (batch.isBlocked) {
          throw new ServiceError(
            `Batch ${batch.batchNumber} is blocked and cannot be issued`,
            400,
          );
        }
        if (batch.expiryDate && batch.expiryDate <= new Date()) {
          batch.isBlocked = true;
          batch.blockReason = "Expired";
          await batch.save({ session });
          throw new ServiceError(
            `Batch ${batch.batchNumber} has expired and cannot be issued`,
            400,
          );
        }
        if (batch.quantity < input.quantity) {
          throw new ServiceError(
            `Insufficient quantity in batch ${batch.batchNumber} (${batch.quantity} available)`,
            400,
          );
        }
        batch.quantity -= input.quantity;
        await batch.save({ session });
      } else if (product.trackingType === "batch_tracked") {
        // Verify non-expired unblocked batch capacity exists
        const now = new Date();
        const validBatches = await InventoryBatch.find({
          product: product._id,
          isBlocked: false,
          quantity: { $gt: 0 },
          $or: [{ expiryDate: { $gt: now } }, { expiryDate: null }, { expiryDate: { $exists: false } }],
        })
          .sort({ expiryDate: 1 })
          .session(session);

        if (validBatches.length > 0) {
          let remaining = input.quantity;
          const totalValid = validBatches.reduce((s, b) => s + b.quantity, 0);
          if (totalValid < remaining) {
            throw new ServiceError(
              `Insufficient non-expired batch stock (${totalValid} valid units available)`,
              400,
            );
          }
          for (const b of validBatches) {
            if (remaining <= 0) break;
            const take = Math.min(b.quantity, remaining);
            b.quantity -= take;
            remaining -= take;
            await b.save({ session });
          }
        }
      }

      const prevQty = inv.availableStock;
      inv.issuedStock += input.quantity;
      const computed = computeAvailable(inv);
      if (computed < 0) {
        throw new ServiceError("Stock operation would result in negative inventory", 400);
      }
      inv.availableStock = computed;
      newAvailable = computed;
      await inv.save({ session });

      if (input.requestId) {
        await Request.findByIdAndUpdate(
          input.requestId,
          {
            $set: { status: "issued" },
            $push: {
              statusHistory: {
                status: "issued",
                changedBy: actor.id,
                changedAt: new Date(),
                remarks: input.remarks || `Issued ${input.quantity} units`,
              },
            },
          },
          { session },
        );
      }

      const [mov] = await StockMovement.create(
        [
          {
            movementId: generateCode("MOV"),
            product: product._id,
            movementType: "issued",
            quantity: input.quantity,
            previousQuantity: prevQty,
            newQuantity: newAvailable,
            referenceId: input.requestId || undefined,
            referenceModel: input.requestId ? "Request" : undefined,
            performedBy: actor.id,
            remarks: input.remarks || "Stock issued",
          },
        ],
        { session },
      );
      movementId = mov._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "STOCK_ISSUED",
    module: "inventory",
    recordId: movementId,
    recordModel: "StockMovement",
    ipAddress: actor.ipAddress,
    newValue: {
      product: product.name,
      quantity: input.quantity,
      newAvailable,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "stock_issued",
    title: "Stock Issued",
    message: `Issued ${input.quantity} ${product.unitOfMeasurement} of ${product.name}. Remaining: ${newAvailable}.`,
    data: { productId: product._id.toString(), newAvailable },
    dashboardEvent: "stock_issued",
  });

  await checkAndAlertLowStock(product._id as mongoose.Types.ObjectId, newAvailable);

  return { productId: product._id.toString(), availableStock: newAvailable };
}

export async function adjustStock(
  input: z.infer<typeof adjustStockSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const product = await Product.findById(input.product).lean();
  if (!product) throw new ServiceError("Product not found", 404);

  const session = await mongoose.startSession();
  let newAvailable = 0;
  let movementId = "";

  try {
    await session.withTransaction(async () => {
      let inv = await Inventory.findOne({ product: product._id }).session(session);
      if (!inv) {
        [inv] = await Inventory.create(
          [{ product: product._id, openingStock: 0, availableStock: 0 }],
          { session },
        );
      }

      const prevQty = inv.availableStock;
      if (input.movementType === "returned") {
        if (input.quantityDelta < 0) {
          throw new ServiceError("Returned quantity must be positive", 400);
        }
        inv.returnedStock += input.quantityDelta;
      } else if (input.movementType === "damaged") {
        const dmg = Math.abs(input.quantityDelta);
        inv.damagedStock += dmg;
      } else {
        inv.adjustmentStock += input.quantityDelta;
      }

      const computed = computeAvailable(inv);
      if (computed < 0) {
        throw new ServiceError(
          `Operation denied: stock cannot go negative (current: ${prevQty})`,
          400,
        );
      }
      inv.availableStock = computed;
      newAvailable = computed;
      await inv.save({ session });

      const [mov] = await StockMovement.create(
        [
          {
            movementId: generateCode("MOV"),
            product: product._id,
            movementType: input.movementType,
            quantity: input.quantityDelta,
            previousQuantity: prevQty,
            newQuantity: newAvailable,
            referenceId: input.referenceId || undefined,
            referenceModel: "StockAdjustment",
            performedBy: actor.id,
            remarks: input.remarks,
          },
        ],
        { session },
      );
      movementId = mov._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: `STOCK_${input.movementType.toUpperCase()}`,
    module: "inventory",
    recordId: movementId,
    recordModel: "StockMovement",
    ipAddress: actor.ipAddress,
    newValue: {
      product: product.name,
      movementType: input.movementType,
      delta: input.quantityDelta,
      newAvailable,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "stock_issued",
    title: "Stock Adjusted",
    message: `${product.name} (${input.movementType}): ${input.quantityDelta}. Available: ${newAvailable}.`,
    data: { productId: product._id.toString(), newAvailable },
    dashboardEvent: "stock_adjusted",
  });

  await checkAndAlertLowStock(product._id as mongoose.Types.ObjectId, newAvailable);

  return { productId: product._id.toString(), availableStock: newAvailable };
}
