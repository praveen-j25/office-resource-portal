import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import { Product, Category, Inventory } from "@/models";
import { generateCode } from "@/lib/utils";
import { recordAuditLog } from "./audit.service";
import { ServiceError } from "./user.service";
import { productSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

export async function listProducts(params: {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  trackingType?: string;
  isActive?: string | null;
}) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};

  if (params.search) {
    const regex = { $regex: params.search.trim(), $options: "i" };
    query.$or = [
      { name: regex },
      { productCode: regex },
      { productId: regex },
      { partNumber: regex },
      { brand: regex },
    ];
  }
  if (params.category) query.category = params.category;
  if (params.trackingType) query.trackingType = params.trackingType;
  if (params.isActive === "true") query.isActive = true;
  if (params.isActive === "false") query.isActive = false;

  const [products, total] = await Promise.all([
    Product.find(query)
      .populate("category", "name code")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean(),
    Product.countDocuments(query),
  ]);

  const productIds = products.map((p) => p._id);
  const inventories = await Inventory.find({ product: { $in: productIds } })
    .select("product availableStock reservedStock issuedStock")
    .lean();

  const invMap = new Map(
    inventories.map((inv) => [inv.product.toString(), inv]),
  );

  const enriched = products.map((p) => {
    const inv = invMap.get(p._id.toString());
    return {
      ...p,
      availableStock: inv?.availableStock ?? 0,
      reservedStock: inv?.reservedStock ?? 0,
      issuedStock: inv?.issuedStock ?? 0,
    };
  });

  return {
    data: enriched,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createProduct(
  input: z.infer<typeof productSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();

  const category = await Category.findById(input.category).lean();
  if (!category) {
    throw new ServiceError("Invalid product category", 400);
  }

  const existingCode = await Product.findOne({
    productCode: input.productCode.toUpperCase(),
  }).lean();
  if (existingCode) {
    throw new ServiceError("Product code already exists", 409);
  }

  const session = await mongoose.startSession();
  let createdProductId = "";

  try {
    await session.withTransaction(async () => {
      const [created] = await Product.create(
        [
          {
            ...input,
            productId: generateCode("PRD"),
            productCode: input.productCode.toUpperCase(),
          },
        ],
        { session },
      );

      await Inventory.create(
        [
          {
            product: created._id,
            openingStock: 0,
            availableStock: 0,
          },
        ],
        { session },
      );

      createdProductId = created._id.toString();
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "PRODUCT_CREATED",
    module: "products",
    recordId: createdProductId,
    recordModel: "Product",
    ipAddress: actor.ipAddress,
    newValue: { name: input.name, productCode: input.productCode.toUpperCase() },
  });

  return await Product.findById(createdProductId)
    .populate("category", "name code")
    .lean();
}

export async function updateProduct(
  id: string,
  input: Partial<z.infer<typeof productSchema>>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const existing = await Product.findById(id);
  if (!existing) throw new ServiceError("Product not found", 404);

  if (input.productCode && input.productCode.toUpperCase() !== existing.productCode) {
    const dup = await Product.findOne({
      productCode: input.productCode.toUpperCase(),
      _id: { $ne: existing._id },
    }).lean();
    if (dup) throw new ServiceError("Product code already exists", 409);
  }

  const prev = {
    name: existing.name,
    productCode: existing.productCode,
    minimumStockLevel: existing.minimumStockLevel,
    reorderLevel: existing.reorderLevel,
    isActive: existing.isActive,
  };

  Object.assign(existing, {
    ...input,
    ...(input.productCode ? { productCode: input.productCode.toUpperCase() } : {}),
  });
  await existing.save();

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "PRODUCT_UPDATED",
    module: "products",
    recordId: existing._id.toString(),
    recordModel: "Product",
    ipAddress: actor.ipAddress,
    previousValue: prev,
    newValue: {
      name: existing.name,
      productCode: existing.productCode,
      minimumStockLevel: existing.minimumStockLevel,
      reorderLevel: existing.reorderLevel,
      isActive: existing.isActive,
    },
  });

  return await Product.findById(existing._id)
    .populate("category", "name code")
    .lean();
}
