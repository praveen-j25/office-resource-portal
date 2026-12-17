import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import {
  User,
  Role,
  Product,
  Inventory,
  InventoryBatch,
  Asset,
  Request,
  Purchase,
  Vendor,
  WarrantyRecord,
  AuditLog,
} from "@/models";

export async function getMDDashboardData() {
  await dbConnect();

  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysFromNow = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);

  const [empRole, adminRole] = await Promise.all([
    Role.findOne({ name: "employee" }).lean(),
    Role.findOne({ name: "admin" }).lean(),
  ]);

  const [
    totalEmployees,
    totalAdmins,
    totalProducts,
    totalVendors,
    inventories,
    totalAssignedAssets,
    requestStats,
    purchaseSummary,
    expiringBatchesCount,
    expiredBatchesCount,
    warrantyStats,
    warrantyExpiringCount,
    monthlySpendRaw,
    productSpendRaw,
    deptSpendRaw,
    vendorSpendRaw,
    recentActivities,
  ] = await Promise.all([
    empRole ? User.countDocuments({ role: empRole._id, isActive: true }) : 0,
    adminRole ? User.countDocuments({ role: adminRole._id, isActive: true }) : 0,
    Product.countDocuments({ isActive: true }),
    Vendor.countDocuments({ isActive: true }),
    Inventory.find()
      .populate("product", "minimumStockLevel")
      .lean(),
    Asset.countDocuments({ status: "assigned" }),
    Request.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: 1 },
          totalSpentPaise: { $sum: "$grandTotal" },
          totalPaidPaise: { $sum: "$paidAmount" },
        },
      },
    ]),
    InventoryBatch.countDocuments({
      quantity: { $gt: 0 },
      expiryDate: { $gte: now, $lte: thirtyDaysFromNow },
    }),
    InventoryBatch.countDocuments({
      quantity: { $gt: 0 },
      expiryDate: { $lt: now },
    }),
    WarrantyRecord.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Asset.countDocuments({
      warrantyEndDate: { $gte: now, $lte: sixtyDaysFromNow },
    }),
    Purchase.aggregate([
      {
        $match: {
          status: { $ne: "cancelled" },
          purchaseDate: { $gte: twelveMonthsAgo },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$purchaseDate" },
            month: { $month: "$purchaseDate" },
          },
          amountPaise: { $sum: "$grandTotal" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      { $group: { _id: "$product", amountPaise: { $sum: "$grandTotal" } } },
      { $sort: { amountPaise: -1 } },
      { $limit: 6 },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
    ]),
    Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" }, department: { $exists: true, $ne: null } } },
      { $group: { _id: "$department", amountPaise: { $sum: "$grandTotal" } } },
      { $sort: { amountPaise: -1 } },
      {
        $lookup: {
          from: "departments",
          localField: "_id",
          foreignField: "_id",
          as: "dept",
        },
      },
      { $unwind: { path: "$dept", preserveNullAndEmptyArrays: true } },
    ]),
    Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      { $group: { _id: "$vendor", amountPaise: { $sum: "$grandTotal" } } },
      { $sort: { amountPaise: -1 } },
      { $limit: 6 },
      {
        $lookup: {
          from: "vendors",
          localField: "_id",
          foreignField: "_id",
          as: "vendor",
        },
      },
      { $unwind: { path: "$vendor", preserveNullAndEmptyArrays: true } },
    ]),
    AuditLog.find({
      action: {
        $in: [
          "REQUEST_SUBMITTED",
          "REQUEST_APPROVED",
          "REQUEST_REJECTED",
          "PURCHASE_CREATED",
          "PURCHASE_UPDATED",
          "INVOICE_UPLOADED",
          "STOCK_RECEIVED",
          "STOCK_ISSUED",
          "ASSET_CREATED",
          "ASSET_ASSIGN",
          "EMPLOYEE_CREATED",
        ],
      },
    })
      .populate("userId", "firstName lastName employeeId")
      .sort({ timestamp: -1 })
      .limit(12)
      .lean(),
  ]);

  let totalAvailableStock = 0;
  let totalIssuedStock = 0;
  let totalDamagedStock = 0;
  let lowStockProducts = 0;

  for (const inv of inventories) {
    totalAvailableStock += inv.availableStock || 0;
    totalIssuedStock += inv.issuedStock || 0;
    totalDamagedStock += inv.damagedStock || 0;
    const minLevel =
      (inv.product as unknown as { minimumStockLevel?: number })
        ?.minimumStockLevel ?? 0;
    if ((inv.availableStock || 0) <= minLevel) {
      lowStockProducts++;
    }
  }

  const reqCountMap = new Map<string, number>(
    requestStats.map((r) => [String(r._id), Number(r.count)]),
  );
  const totalRequests = Array.from(reqCountMap.values()).reduce((a, b) => a + b, 0);
  const pendingRequests =
    (reqCountMap.get("submitted") || 0) + (reqCountMap.get("under_review") || 0);
  const approvedRequests = reqCountMap.get("approved") || 0;
  const rejectedRequests = reqCountMap.get("rejected") || 0;
  const completedRequests =
    (reqCountMap.get("completed") || 0) + (reqCountMap.get("issued") || 0);

  const pSum = purchaseSummary[0] || {
    totalPurchases: 0,
    totalSpentPaise: 0,
    totalPaidPaise: 0,
  };

  const wMap = new Map<string, number>(
    warrantyStats.map((w) => [String(w._id), Number(w.count)]),
  );

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return {
    kpis: {
      totalEmployees,
      totalAdmins,
      totalProducts,
      totalAvailableStock,
      totalAssignedAssets,
      pendingRequests,
      approvedRequests,
      rejectedRequests,
      totalPurchases: pSum.totalPurchases,
      totalMoneySpentPaise: pSum.totalSpentPaise,
      lowStockProducts,
      expiringProducts: expiringBatchesCount + expiredBatchesCount,
      warrantyExpiring: warrantyExpiringCount,
      totalVendors,
    },
    purchaseAnalytics: {
      monthlyExpenditure: monthlySpendRaw.map((m) => ({
        label: `${monthNames[(m._id.month - 1) % 12]} ${m._id.year}`,
        amountRupees: Math.round((m.amountPaise || 0) / 100),
        orders: m.count,
      })),
      totalPaidPaise: pSum.totalPaidPaise,
      totalOutstandingPaise: Math.max(0, pSum.totalSpentPaise - pSum.totalPaidPaise),
      productWiseSpending: productSpendRaw.map((p) => ({
        name: p.product?.name || "Unknown",
        amountRupees: Math.round((p.amountPaise || 0) / 100),
      })),
      departmentWiseSpending: deptSpendRaw.map((d) => ({
        name: d.dept?.name || "Unassigned",
        amountRupees: Math.round((d.amountPaise || 0) / 100),
      })),
      vendorWiseSpending: vendorSpendRaw.map((v) => ({
        name: v.vendor?.companyName || "Unknown",
        amountRupees: Math.round((v.amountPaise || 0) / 100),
      })),
    },
    inventoryOverview: {
      availableStock: totalAvailableStock,
      issuedStock: totalIssuedStock,
      lowStock: lowStockProducts,
      damagedStock: totalDamagedStock,
      expiredStock: expiredBatchesCount,
    },
    requestOverview: {
      total: totalRequests,
      pending: pendingRequests,
      approved: approvedRequests,
      rejected: rejectedRequests,
      completed: completedRequests,
    },
    warrantyOverview: {
      active: wMap.get("active") || 0,
      expiringSoon: wMap.get("expiring_soon") || 0,
      expired: wMap.get("expired") || 0,
      underRepair: wMap.get("under_repair") || 0,
    },
    recentActivities,
  };
}

export async function getAdminDashboardData() {
  await dbConnect();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const sixtyDays = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

  const empRole = await Role.findOne({ name: "employee" }).lean();

  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    totalEmployees,
    totalProducts,
    inventories,
    pendingRequests,
    approvedRequests,
    purchaseOrders,
    monthlySpendRaw,
    monthlyChartRaw,
    warrantyAlerts,
    expiryAlerts,
    pendingList,
  ] = await Promise.all([
    empRole ? User.countDocuments({ role: empRole._id, isActive: true }) : 0,
    Product.countDocuments({ isActive: true }),
    Inventory.find()
      .populate("product", "name productCode minimumStockLevel unitOfMeasurement")
      .lean(),
    Request.countDocuments({ status: { $in: ["submitted", "under_review"] } }),
    Request.countDocuments({ status: "approved" }),
    Purchase.countDocuments({ status: { $ne: "cancelled" } }),
    Purchase.aggregate([
      {
        $match: {
          status: { $ne: "cancelled" },
          purchaseDate: { $gte: monthStart },
        },
      },
      { $group: { _id: null, totalPaise: { $sum: "$grandTotal" } } },
    ]),
    Purchase.aggregate([
      {
        $match: {
          status: { $ne: "cancelled" },
          purchaseDate: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: { year: { $year: "$purchaseDate" }, month: { $month: "$purchaseDate" } },
          amountPaise: { $sum: "$grandTotal" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Asset.countDocuments({ warrantyEndDate: { $lte: sixtyDays } }),
    InventoryBatch.countDocuments({
      quantity: { $gt: 0 },
      expiryDate: { $lte: thirtyDays },
    }),
    Request.find({ status: { $in: ["submitted", "under_review"] } })
      .populate("employee", "firstName lastName employeeId")
      .populate("product", "name productCode unitOfMeasurement")
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  let availableStock = 0;
  let lowStock = 0;
  const lowStockItems: {
    productId: string;
    name: string;
    productCode: string;
    availableStock: number;
    minimumStockLevel: number;
    unitOfMeasurement: string;
  }[] = [];

  for (const inv of inventories) {
    availableStock += inv.availableStock || 0;
    const prod = inv.product as unknown as {
      _id?: unknown;
      name?: string;
      productCode?: string;
      minimumStockLevel?: number;
      unitOfMeasurement?: string;
    };
    const min = prod?.minimumStockLevel ?? 0;
    if ((inv.availableStock || 0) <= min) {
      lowStock++;
      if (prod?.name) {
        lowStockItems.push({
          productId: String(prod._id || ""),
          name: prod.name,
          productCode: prod.productCode || "",
          availableStock: inv.availableStock || 0,
          minimumStockLevel: min,
          unitOfMeasurement: prod.unitOfMeasurement || "pcs",
        });
      }
    }
  }

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return {
    kpis: {
      totalEmployees,
      totalProducts,
      availableStock,
      lowStock,
      pendingRequests,
      approvedRequests,
      purchaseOrders,
      monthlyExpensesPaise: monthlySpendRaw[0]?.totalPaise || 0,
      warrantyAlerts,
      expiryAlerts,
    },
    pendingList,
    lowStockItems: lowStockItems.slice(0, 6),
    monthlyExpenditure: monthlyChartRaw.map((m) => ({
      label: `${monthNames[(m._id.month - 1) % 12]} ${m._id.year}`,
      amountRupees: Math.round((m.amountPaise || 0) / 100),
      orders: m.orders,
    })),
  };
}

export async function getEmployeeDashboardData(userId: string) {
  await dbConnect();
  const empObjId = new mongoose.Types.ObjectId(userId);

  const [
    requestStats,
    assignedAssetsCount,
    recentRequests,
    availableProducts,
  ] = await Promise.all([
    Request.aggregate([
      { $match: { employee: empObjId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Asset.countDocuments({ assignedEmployee: empObjId, status: "assigned" }),
    Request.find({ employee: empObjId })
      .populate("product", "name productCode unitOfMeasurement")
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    Product.find({ isActive: true })
      .populate("category", "name")
      .sort({ name: 1 })
      .limit(8)
      .lean(),
  ]);

  const invList = await Inventory.find({
    product: { $in: availableProducts.map((p) => p._id) },
  })
    .select("product availableStock")
    .lean();
  const invMap = new Map(invList.map((i) => [i.product.toString(), i.availableStock]));

  const counts = new Map<string, number>(
    requestStats.map((r) => [String(r._id), Number(r.count)]),
  );

  return {
    stats: {
      totalRequests: Array.from(counts.values()).reduce((a, b) => a + b, 0),
      pending: (counts.get("submitted") || 0) + (counts.get("under_review") || 0),
      approved: counts.get("approved") || 0,
      rejected: counts.get("rejected") || 0,
      completed: (counts.get("completed") || 0) + (counts.get("issued") || 0),
      assignedAssets: assignedAssetsCount,
    },
    availableProducts: availableProducts.map((p) => ({
      ...p,
      availableStock: invMap.get(p._id.toString()) ?? 0,
    })),
    recentRequests,
  };
}
