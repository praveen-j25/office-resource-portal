import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import { Asset, AssetAssignment, WarrantyRecord, Product, User } from "@/models";
import type { WarrantyStatus } from "@/models/Asset";
import { generateCode, rupeesToPaise } from "@/lib/utils";
import { recordAuditLog } from "./audit.service";
import { ServiceError } from "./user.service";
import { notifyRoleUsers, sendNotification } from "@/lib/realtime/ably";
import { createAssetSchema, updateAssetSchema } from "@/lib/validations/schemas";
import type { z } from "zod";
import type { UserRole } from "@/lib/permissions/rbac";

function deriveWarrantyStatus(endDate?: Date): WarrantyStatus {
  if (!endDate) return "active";
  const now = new Date();
  if (endDate < now) return "expired";
  const sixtyDays = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  if (endDate <= sixtyDays) return "expiring_soon";
  return "active";
}

export async function listAssets(
  params: {
    page?: number;
    limit?: number;
    status?: string;
    warrantyStatus?: string;
    search?: string;
  },
  viewer: { id: string; role: UserRole },
) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};

  // Strict employee isolation: employees see only their own assigned assets
  if (viewer.role === "employee") {
    query.assignedEmployee = viewer.id;
  }

  if (params.status) query.status = params.status;
  if (params.warrantyStatus) query.warrantyStatus = params.warrantyStatus;
  if (params.search) {
    const regex = { $regex: params.search.trim(), $options: "i" };
    query.$or = [
      { assetId: regex },
      { serialNumber: regex },
      { brand: regex },
      { model: regex },
    ];
  }

  const [assets, total] = await Promise.all([
    Asset.find(query)
      .populate("product", "name productCode")
      .populate("assignedEmployee", "firstName lastName employeeId email")
      .populate("department", "name code")
      .populate("warrantyRecord")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean(),
    Asset.countDocuments(query),
  ]);

  return {
    data: assets,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createAsset(
  input: z.infer<typeof createAssetSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();

  const product = await Product.findById(input.product).lean();
  if (!product) throw new ServiceError("Product not found", 404);

  const dupSerial = await Asset.findOne({
    serialNumber: input.serialNumber.trim(),
  }).lean();
  if (dupSerial) {
    throw new ServiceError("Asset with this serial number already exists", 409);
  }

  let departmentId = input.department || undefined;
  if (input.assignedEmployee) {
    const emp = await User.findById(input.assignedEmployee).select("department").lean();
    if (!emp) throw new ServiceError("Assigned employee not found", 404);
    if (!departmentId && emp.department) departmentId = emp.department.toString();
  }

  const warrantyStart = input.warrantyStartDate
    ? new Date(input.warrantyStartDate)
    : undefined;
  const warrantyEnd = input.warrantyEndDate
    ? new Date(input.warrantyEndDate)
    : undefined;
  const warrantyStatus = deriveWarrantyStatus(warrantyEnd);

  const session = await mongoose.startSession();
  let assetId = "";

  try {
    await session.withTransaction(async () => {
      const [asset] = await Asset.create(
        [
          {
            assetId: generateCode("AST"),
            product: product._id,
            serialNumber: input.serialNumber.trim(),
            partNumber:
              (input.partNumber || product.partNumber || "").trim().toUpperCase() ||
              undefined,
            brand: input.brand || product.brand,
            model: input.model,
            purchaseDate: input.purchaseDate ? new Date(input.purchaseDate) : undefined,
            purchaseCost:
              input.purchaseCostRupees !== undefined
                ? rupeesToPaise(input.purchaseCostRupees)
                : undefined,
            invoiceReference: input.invoiceReference,
            warrantyStartDate: warrantyStart,
            warrantyEndDate: warrantyEnd,
            warrantyStatus,
            assignedEmployee: input.assignedEmployee || undefined,
            department: departmentId,
            condition: input.condition,
            status: input.assignedEmployee ? "assigned" : "available",
            location: input.location,
            createdBy: actor.id,
          },
        ],
        { session },
      );

      if (warrantyEnd) {
        const [wr] = await WarrantyRecord.create(
          [
            {
              asset: asset._id,
              warrantyStartDate: warrantyStart || new Date(),
              warrantyEndDate: warrantyEnd,
              status: warrantyStatus,
              repairHistory: [],
            },
          ],
          { session },
        );
        asset.warrantyRecord = wr._id as mongoose.Types.ObjectId;
        await asset.save({ session });
      }

      if (input.assignedEmployee) {
        await AssetAssignment.create(
          [
            {
              asset: asset._id,
              employee: input.assignedEmployee,
              assignedDate: new Date(),
              conditionAtAssignment: input.condition,
              assignedBy: actor.id,
              remarks: "Initial assignment",
            },
          ],
          { session },
        );
      }

      assetId = asset._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "ASSET_CREATED",
    module: "assets",
    recordId: assetId,
    recordModel: "Asset",
    ipAddress: actor.ipAddress,
    newValue: { serialNumber: input.serialNumber, product: product.name },
  });

  if (input.assignedEmployee) {
    await sendNotification({
      recipient: input.assignedEmployee,
      recipientRole: "employee",
      type: "stock_issued",
      title: "IT Asset Assigned",
      message: `${product.name} (SN: ${input.serialNumber}) has been assigned to you.`,
      data: { assetId },
    });
  }

  await notifyRoleUsers("super_admin", {
    type: "stock_issued",
    title: "Asset Registered",
    message: `Asset ${product.name} (SN: ${input.serialNumber}) registered.`,
    data: { assetId },
    dashboardEvent: "asset_updated",
  });

  return await Asset.findById(assetId)
    .populate("product", "name productCode")
    .populate("assignedEmployee", "firstName lastName employeeId")
    .populate("department", "name code")
    .populate("warrantyRecord")
    .lean();
}

export async function updateAssetLifecycle(
  id: string,
  input: z.infer<typeof updateAssetSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const asset = await Asset.findById(id).populate("product", "name");
  if (!asset) throw new ServiceError("Asset not found", 404);

  const prev = {
    status: asset.status,
    assignedEmployee: asset.assignedEmployee?.toString(),
    warrantyStatus: asset.warrantyStatus,
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (input.action === "assign") {
        if (!input.assignedEmployee) {
          throw new ServiceError("Employee is required for asset assignment", 400);
        }
        const emp = await User.findById(input.assignedEmployee).session(session);
        if (!emp || !emp.isActive) {
          throw new ServiceError("Target employee not found or inactive", 404);
        }

        // Close any previous open assignment
        await AssetAssignment.updateMany(
          { asset: asset._id, returnedDate: { $exists: false } },
          {
            $set: {
              returnedDate: new Date(),
              conditionAtReturn: asset.condition,
              remarks: "Reassigned",
            },
          },
          { session },
        );

        asset.assignedEmployee = emp._id as mongoose.Types.ObjectId;
        asset.department = emp.department;
        asset.status = "assigned";
        if (input.condition) asset.condition = input.condition;
        if (input.location) asset.location = input.location;

        await AssetAssignment.create(
          [
            {
              asset: asset._id,
              employee: emp._id,
              assignedDate: new Date(),
              conditionAtAssignment: asset.condition,
              remarks: input.remarks,
              assignedBy: actor.id,
            },
          ],
          { session },
        );
      } else if (input.action === "return") {
        await AssetAssignment.updateMany(
          { asset: asset._id, returnedDate: { $exists: false } },
          {
            $set: {
              returnedDate: new Date(),
              conditionAtReturn: input.condition || asset.condition,
              remarks: input.remarks || "Returned to inventory",
            },
          },
          { session },
        );
        asset.assignedEmployee = undefined;
        asset.status = "available";
        if (input.condition) asset.condition = input.condition;
      } else if (input.action === "repair") {
        asset.status = "under_repair";
        asset.warrantyStatus = "under_repair";

        let wr = await WarrantyRecord.findOne({ asset: asset._id }).session(session);
        if (!wr) {
          [wr] = await WarrantyRecord.create(
            [
              {
                asset: asset._id,
                warrantyStartDate: asset.warrantyStartDate || new Date(),
                warrantyEndDate: asset.warrantyEndDate || new Date(),
                status: "under_repair",
                repairHistory: [],
              },
            ],
            { session },
          );
          asset.warrantyRecord = wr._id as mongoose.Types.ObjectId;
        }
        wr.status = "under_repair";
        wr.repairHistory.push({
          date: new Date(),
          issue: input.repairIssue || "Reported fault",
          resolution: input.repairResolution || "In repair",
          cost: rupeesToPaise(input.repairCostRupees || 0),
          performedBy: new mongoose.Types.ObjectId(actor.id),
        });
        await wr.save({ session });
      } else if (input.action === "complete_repair") {
        asset.status = asset.assignedEmployee ? "assigned" : "available";
        const nextWStatus = deriveWarrantyStatus(asset.warrantyEndDate);
        asset.warrantyStatus = nextWStatus;
        if (input.condition) asset.condition = input.condition;

        const wr = await WarrantyRecord.findOne({ asset: asset._id }).session(session);
        if (wr) {
          wr.status = nextWStatus;
          if (wr.repairHistory.length > 0 && input.repairResolution) {
            wr.repairHistory[wr.repairHistory.length - 1].resolution =
              input.repairResolution;
          }
          await wr.save({ session });
        }
      } else if (input.action === "replace") {
        asset.status = "replaced";
        asset.warrantyStatus = "replaced";
        asset.assignedEmployee = undefined;
        await WarrantyRecord.findOneAndUpdate(
          { asset: asset._id },
          { $set: { status: "replaced" } },
          { session },
        );
      } else {
        if (input.condition) asset.condition = input.condition;
        if (input.location !== undefined) asset.location = input.location;
        if (input.warrantyEndDate) {
          const wEnd = new Date(input.warrantyEndDate);
          asset.warrantyEndDate = wEnd;
          asset.warrantyStatus = deriveWarrantyStatus(wEnd);
          await WarrantyRecord.findOneAndUpdate(
            { asset: asset._id },
            {
              $set: {
                warrantyEndDate: wEnd,
                status: asset.warrantyStatus,
              },
              $setOnInsert: {
                warrantyStartDate: asset.warrantyStartDate || new Date(),
              },
            },
            { upsert: true, session },
          );
        }
      }

      await asset.save({ session });
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: `ASSET_${input.action.toUpperCase()}`,
    module: "assets",
    recordId: asset._id.toString(),
    recordModel: "Asset",
    ipAddress: actor.ipAddress,
    previousValue: prev,
    newValue: {
      status: asset.status,
      assignedEmployee: asset.assignedEmployee?.toString(),
      warrantyStatus: asset.warrantyStatus,
    },
  });

  if (input.action === "assign" && input.assignedEmployee) {
    const productName =
      (asset.product as unknown as { name?: string })?.name || "Asset";
    await sendNotification({
      recipient: input.assignedEmployee,
      recipientRole: "employee",
      type: "stock_issued",
      title: "Asset Assigned",
      message: `${productName} (${asset.assetId}, SN: ${asset.serialNumber}) has been assigned to you.`,
      data: { assetId: asset._id.toString() },
    });
  }

  await notifyRoleUsers("super_admin", {
    type: "stock_issued",
    title: `Asset ${asset.assetId} Updated`,
    message: `Action: ${input.action} · Status: ${asset.status}`,
    data: { assetId: asset._id.toString() },
    dashboardEvent: "asset_updated",
  });

  return await Asset.findById(asset._id)
    .populate("product", "name productCode")
    .populate("assignedEmployee", "firstName lastName employeeId")
    .populate("department", "name code")
    .populate("warrantyRecord")
    .lean();
}
