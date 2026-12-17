import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { NextRequest } from "next/server";

// Mock NextAuth getServerSession so route/authorizeApi tests can simulate any role
let mockSession: {
  user: {
    id: string;
    employeeId: string;
    username: string;
    email: string;
    role: "super_admin" | "admin" | "employee";
    firstName: string;
    lastName: string;
    isActive: boolean;
  };
} | null = null;

vi.mock("next-auth", () => ({
  default: () => ({}),
  getServerSession: async () => mockSession,
}));

describe("Full End-to-End Backend, RBAC & Transaction Acceptance Suite", () => {
  let replSet: MongoMemoryReplSet;
  let mdUser: { _id: mongoose.Types.ObjectId; employeeId: string; username: string; email: string; firstName: string; lastName: string };
  let adminUser: { _id: mongoose.Types.ObjectId; employeeId: string; username: string; email: string; firstName: string; lastName: string };
  let emp1User: { _id: mongoose.Types.ObjectId; employeeId: string; username: string; email: string; firstName: string; lastName: string };
  let emp2User: { _id: mongoose.Types.ObjectId; employeeId: string; username: string; email: string; firstName: string; lastName: string };

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
      instanceOpts: [{ launchTimeout: 60000, storageEngine: "wiredTiger" }],
    });
    const uri = replSet.getUri();
    process.env.MONGODB_URI = uri;
    process.env.NEXTAUTH_SECRET = "integration-test-secret-minimum-32-chars";
    process.env.SEED_INITIAL_PASSWORD = "TestUser#2026!";

    // Clear cached mongoose connection if any
    (global as unknown as { mongoose?: { conn: unknown; promise: unknown } }).mongoose = {
      conn: null,
      promise: null,
    };

    const { runSeed } = await import("../../scripts/seed");
    await runSeed();

    const { User } = await import("@/models");
    mdUser = (await User.findOne({ username: "md1" }).lean()) as typeof mdUser;
    adminUser = (await User.findOne({ username: "admin1" }).lean()) as typeof adminUser;
    emp1User = (await User.findOne({ username: "emp1" }).lean()) as typeof emp1User;
    emp2User = (await User.findOne({ username: "emp2" }).lean()) as typeof emp2User;
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  function setSessionUser(
    u: typeof mdUser | null,
    role?: "super_admin" | "admin" | "employee",
  ) {
    if (!u || !role) {
      mockSession = null;
      return;
    }
    mockSession = {
      user: {
        id: u._id.toString(),
        employeeId: u.employeeId,
        username: u.username,
        email: u.email,
        role,
        firstName: u.firstName,
        lastName: u.lastName,
        isActive: true,
      },
    };
  }

  it("seeds exactly 3 MDs, 5 Admins, 37 Employees (45 total) and never exposes password hashes", async () => {
    const { User, Role } = await import("@/models");
    const [mdRole, admRole, empRole] = await Promise.all([
      Role.findOne({ name: "super_admin" }).lean(),
      Role.findOne({ name: "admin" }).lean(),
      Role.findOne({ name: "employee" }).lean(),
    ]);

    expect(await User.countDocuments()).toBe(45);
    expect(await User.countDocuments({ role: mdRole!._id })).toBe(3);
    expect(await User.countDocuments({ role: admRole!._id })).toBe(5);
    expect(await User.countDocuments({ role: empRole!._id })).toBe(37);

    const found = await User.findOne({ username: "emp1" });
    const json = found!.toJSON() as unknown as Record<string, unknown>;
    expect(json.password).toBeUndefined();
    expect(json.passwordResetToken).toBeUndefined();
  });

  it("enforces strict read-only access for Super Admin (MD) across all mutations including user creation while permitting reads and report downloads", async () => {
    const { authorizeApi } = await import("@/lib/permissions/rbac");
    const { AuditLog, Department } = await import("@/models");
    const { createEmployeeUser } = await import("@/services/user.service");
    setSessionUser(mdUser, "super_admin");

    const postUserReq = new NextRequest("http://localhost:3000/api/users", {
      method: "POST",
    });
    const postUserAuth = await authorizeApi(postUserReq, {
      action: "create",
      resource: "users",
    });
    expect(postUserAuth.errorResponse?.status).toBe(403);

    const dept = await Department.findOne({ code: "OPS" }).lean();
    await expect(
      createEmployeeUser(
        {
          employeeId: "EMP-039",
          username: "emp39",
          email: "emp39@company.local",
          password: "StrongPassword#39",
          firstName: "MDAdded",
          lastName: "Employee",
          department: dept!._id.toString(),
          isActive: true,
          role: "employee",
        },
        { id: mdUser._id.toString(), role: "super_admin" },
      ),
    ).rejects.toThrow(/Only Admins/i);

    const patchUserReq = new NextRequest("http://localhost:3000/api/users/123", {
      method: "PATCH",
    });
    const patchUserAuth = await authorizeApi(patchUserReq, {
      action: "update",
      resource: "users",
    });
    expect(patchUserAuth.errorResponse?.status).toBe(403);

    const patchReq = new NextRequest("http://localhost:3000/api/inventory", {
      method: "PATCH",
    });
    const patchAuth = await authorizeApi(patchReq, {
      action: "update",
      resource: "inventory",
    });
    expect(patchAuth.errorResponse?.status).toBe(403);

    const getReq = new NextRequest("http://localhost:3000/api/purchases", {
      method: "GET",
    });
    const getAuth = await authorizeApi(getReq, {
      action: "read",
      resource: "purchases",
    });
    expect(getAuth.errorResponse).toBeUndefined();
    expect(getAuth.user?.role).toBe("super_admin");

    const dlReq = new NextRequest("http://localhost:3000/api/reports/monthly", {
      method: "GET",
    });
    const dlAuth = await authorizeApi(dlReq, {
      action: "download",
      resource: "reports",
    });
    expect(dlAuth.errorResponse).toBeUndefined();

    const deniedLogs = await AuditLog.countDocuments({ action: "PERMISSION_DENIED" });
    expect(deniedLogs).toBeGreaterThanOrEqual(2);
  });

  it("allows Admin to create Employee accounts but blocks creating Admin or Super Admin accounts", async () => {
    const { createEmployeeUser } = await import("@/services/user.service");
    const { Department } = await import("@/models");
    const dept = await Department.findOne({ code: "IT" }).lean();

    const created = await createEmployeeUser(
      {
        employeeId: "EMP-038",
        username: "emp38",
        email: "emp38@company.local",
        password: "StrongPassword#38",
        firstName: "New",
        lastName: "Staff",
        department: dept!._id.toString(),
        isActive: true,
        role: "employee",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(created?.employeeId).toBe("EMP-038");

    await expect(
      createEmployeeUser(
        {
          employeeId: "EMP-ADM-999",
          username: "rogueadmin",
          email: "rogue@company.local",
          password: "StrongPassword#99",
          firstName: "Rogue",
          lastName: "Admin",
          isActive: true,
          role: "admin",
        },
        { id: adminUser._id.toString(), role: "admin" },
      ),
    ).rejects.toThrow(/only create Employee accounts/i);
  });

  it("runs complete request -> approval -> GST purchase -> stock receive/issue -> batch expiry -> asset & report workflow", async () => {
    const {
      Product,
      Vendor,
      Inventory,
      InventoryBatch,
      StockMovement,
      Invoice,
    } = await import("@/models");
    const { createProductRequest, getRequestById, updateRequestStatus } =
      await import("@/services/request.service");
    const { createPurchaseRecord } = await import("@/services/purchase.service");
    const { receiveStock, issueStock } = await import("@/services/inventory.service");
    const { createAsset, listAssets } = await import("@/services/asset.service");
    const { getMonthlyExpenseReportData, exportReportFile } =
      await import("@/services/report.service");

    const toner = await Product.findOne({ productCode: "STAT-TNR-BK" }).lean();
    const laptop = await Product.findOne({ productCode: "ELEC-LAP-01" }).lean();
    expect(toner).toBeTruthy();
    expect(laptop).toBeTruthy();

    // 1. Employee 1 submits request
    const req1 = await createProductRequest(
      {
        product: toner!._id.toString(),
        quantity: 2,
        reason: "Department printer toner replacement",
      },
      { id: emp1User._id.toString(), role: "employee" },
    );
    expect(req1?.status).toBe("submitted");

    // 2. Employee 2 CANNOT access Employee 1's request
    await expect(
      getRequestById(req1!._id.toString(), {
        id: emp2User._id.toString(),
        role: "employee",
      }),
    ).rejects.toThrow(/Access denied/i);

    // 3. Employee 1 CANNOT approve their own request
    await expect(
      updateRequestStatus(
        req1!._id.toString(),
        { status: "approved" },
        { id: emp1User._id.toString(), role: "employee" },
      ),
    ).rejects.toThrow(/cannot approve/i);

    // 4. Admin approves request
    const approved = await updateRequestStatus(
      req1!._id.toString(),
      { status: "approved", internalRemarks: "Approved for procurement" },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(approved?.status).toBe("approved");

    // 5. Before creating purchase, monthly expense report shows 0 expenditure (request approval != spent)
    const now = new Date();
    const beforePurchaseReport = await getMonthlyExpenseReportData({
      month: now.getMonth() + 1,
      year: now.getFullYear(),
    });
    expect(beforePurchaseReport.summary.totalExpenditure).toBe(0);

    // 6. Create Vendor & Purchase linked to approved request
    const vendor = await Vendor.create({
      vendorId: "VND-TEST-01",
      companyName: "Apex Office Supplies Pvt Ltd",
      gstin: "29ABCDE1234F1Z5",
      isActive: true,
    });

    const poResult = await createPurchaseRecord(
      {
        request: req1!._id.toString(),
        vendor: vendor._id.toString(),
        product: toner!._id.toString(),
        quantity: 5,
        unitPriceRupees: 1000,
        discountRupees: 0,
        gstType: "cgst_sgst",
        gstRate: 18,
        otherChargesRupees: 0,
        paymentStatus: "paid",
        invoiceNumber: "INV-2026-001",
        status: "ordered",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(poResult.purchase.grandTotal).toBe(590000); // ₹5,900.00 in paise

    // 7. Stock should NOT increase until actual receipt
    const invBeforeReceive = await Inventory.findOne({ product: toner!._id }).lean();
    expect(invBeforeReceive!.availableStock).toBe(10); // initial seeded stock

    // 8. Receive stock with valid batch & expiry
    const futureDate = new Date(Date.now() + 120 * 24 * 60 * 60 * 1000).toISOString();
    const recv = await receiveStock(
      {
        product: toner!._id.toString(),
        quantity: 5,
        purchaseId: poResult.purchase._id.toString(),
        batchNumber: "TNR-BATCH-OK",
        expiryDate: futureDate,
        remarks: "Received from Apex",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(recv.availableStock).toBe(15);

    // 9. Also create an expired batch and verify issuing it is blocked
    const expiredBatch = await InventoryBatch.create({
      product: toner!._id,
      batchNumber: "TNR-BATCH-EXPIRED",
      quantity: 3,
      expiryDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      isBlocked: false,
    });
    await expect(
      issueStock(
        {
          product: toner!._id.toString(),
          quantity: 1,
          batchId: expiredBatch._id.toString(),
        },
        { id: adminUser._id.toString(), role: "admin" },
      ),
    ).rejects.toThrow(/expired/i);

    // 10. Issue stock & prevent negative stock
    const issued = await issueStock(
      {
        product: toner!._id.toString(),
        quantity: 2,
        requestId: req1!._id.toString(),
        remarks: "Issued to emp1",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(issued.availableStock).toBe(13);

    await expect(
      issueStock(
        { product: toner!._id.toString(), quantity: 999 },
        { id: adminUser._id.toString(), role: "admin" },
      ),
    ).rejects.toThrow(/Insufficient stock/i);

    // 11. Concurrent stock issue test (atomic transactions prevent corruption)
    const invBeforeConcurrent = (await Inventory.findOne({ product: toner!._id }).lean())!.availableStock;
    await Promise.all([
      issueStock(
        { product: toner!._id.toString(), quantity: 1 },
        { id: adminUser._id.toString(), role: "admin" },
      ),
      issueStock(
        { product: toner!._id.toString(), quantity: 1 },
        { id: adminUser._id.toString(), role: "admin" },
      ),
    ]);
    const invAfterConcurrent = (await Inventory.findOne({ product: toner!._id }).lean())!.availableStock;
    expect(invAfterConcurrent).toBe(invBeforeConcurrent - 2);

    // Verify StockMovement ledger matches
    const movCount = await StockMovement.countDocuments({ product: toner!._id });
    expect(movCount).toBeGreaterThanOrEqual(5);

    // 12. Serialized Asset assignment & Employee isolation
    await createAsset(
      {
        product: laptop!._id.toString(),
        serialNumber: "SN-LAP-1001",
        brand: "Dell",
        model: "Latitude 5440",
        purchaseCostRupees: 65000,
        warrantyStartDate: new Date().toISOString(),
        warrantyEndDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        assignedEmployee: emp1User._id.toString(),
        condition: "new",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );

    const emp1Assets = await listAssets({}, { id: emp1User._id.toString(), role: "employee" });
    const emp2Assets = await listAssets({}, { id: emp2User._id.toString(), role: "employee" });
    expect(emp1Assets.data.length).toBe(1);
    expect(emp2Assets.data.length).toBe(0);

    // 13. Private Invoice access check (Employee -> 403)
    await Invoice.create({
      invoiceId: "INV-PRIV-01",
      purchase: poResult.purchase._id,
      vendor: vendor._id,
      invoiceNumber: "INV-2026-001",
      invoiceDate: new Date(),
      fileUrl: "/api/invoices/INV-PRIV-01/file",
      fileKey: "private/INV-PRIV-01/inv.pdf",
      originalName: "inv.pdf",
      mimeType: "application/pdf",
      size: 10,
      storageProvider: "local",
      fileData: Buffer.from("%PDF-1.4 test").toString("base64"),
      amount: 590000,
      gstAmount: 90000,
      status: "paid",
      uploadedBy: adminUser._id,
    });

    const { authorizeApi } = await import("@/lib/permissions/rbac");
    setSessionUser(emp1User, "employee");
    const invAuthEmp = await authorizeApi(
      new NextRequest("http://localhost:3000/api/invoices/INV-PRIV-01/file"),
      { action: "download", resource: "invoices", allowedRoles: ["super_admin", "admin"] },
    );
    expect(invAuthEmp.errorResponse?.status).toBe(403);

    // 14. Monthly Expense Report & Excel/PDF Exports
    const afterReport = await getMonthlyExpenseReportData({
      month: now.getMonth() + 1,
      year: now.getFullYear(),
    });
    expect(afterReport.summary.totalExpenditure).toBe(5900);
    expect(afterReport.summary.totalGST).toBe(900);
    expect(afterReport.summary.paidAmount).toBe(5900);

    const excelBuf = await exportReportFile({
      type: "monthly",
      format: "excel",
      report: afterReport,
      actor: { id: mdUser._id.toString(), role: "super_admin" },
    });
    expect(excelBuf.subarray(0, 2).toString("utf8")).toBe("PK"); // XLSX zip signature

    const pdfBuf = await exportReportFile({
      type: "monthly",
      format: "pdf",
      report: afterReport,
      actor: { id: mdUser._id.toString(), role: "super_admin" },
    });
    expect(pdfBuf.subarray(0, 4).toString("utf8")).toBe("%PDF");
  });

  it("avoids duplicate notifications in background expiry & low-stock jobs", async () => {
    const { Notification } = await import("@/models");
    const { runExpiryCheckJob } = await import("@/jobs/expiry-checks");

    const beforeCount = await Notification.countDocuments({
      recipient: adminUser._id,
      type: "product_expired",
    });

    await runExpiryCheckJob([30, 15, 7, 0]);
    const afterFirst = await Notification.countDocuments({
      recipient: adminUser._id,
      type: "product_expired",
    });
    await runExpiryCheckJob([30, 15, 7, 0]);
    const afterSecond = await Notification.countDocuments({
      recipient: adminUser._id,
      type: "product_expired",
    });

    expect(afterFirst).toBeGreaterThan(beforeCount);
    expect(afterSecond).toBe(afterFirst); // Deduplicated!
  });

  it("enforces strict MD read-only bounds on user creation and verifies purchase bill/GST/partNo/warranty update + fixed asset auto-registration", async () => {
    const { Product, Vendor, Asset, WarrantyRecord } = await import("@/models");
    const { createPurchaseRecord, updatePurchasePaymentOrStatus } = await import(
      "@/services/purchase.service"
    );
    const { receiveStock } = await import("@/services/inventory.service");
    const { authorizeApi } = await import("@/lib/permissions/rbac");

    setSessionUser(mdUser, "super_admin");
    const postUserAuth = await authorizeApi(
      new NextRequest("http://localhost:3000/api/users", { method: "POST" }),
      { action: "create", resource: "users", allowedRoles: ["admin"] },
    );
    expect(postUserAuth.errorResponse?.status).toBe(403);

    const laptop = await Product.findOne({ productCode: "ELEC-LAP-01" }).lean();
    const vendor = await Vendor.findOne({ vendorId: "VND-TEST-01" }).lean();

    const assetPo = await createPurchaseRecord(
      {
        vendor: vendor!._id.toString(),
        vendorGstin: "29ABCDE1234F1Z5",
        product: laptop!._id.toString(),
        partNumber: "LAT-5440-I7",
        quantity: 1,
        unitPriceRupees: 50000,
        discountRupees: 0,
        gstType: "cgst_sgst",
        gstRate: 18,
        otherChargesRupees: 0,
        paymentStatus: "pending",
        invoiceNumber: "INV-LAP-001",
        warrantyMonths: 24,
        serialNumbers: ["SN-AUTO-5440-01"],
        status: "ordered",
        purchaseJustification: "IT stock replenishment",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );

    const updatedPo = await updatePurchasePaymentOrStatus(
      assetPo.purchase._id.toString(),
      {
        unitPriceRupees: 55000,
        vendorGstin: "27AABCU9603R1ZM",
        partNumber: "LAT-5440-I7-PRO",
        warrantyMonths: 36,
        warrantyNotes: "3-year ProSupport Plus",
        paymentStatus: "paid",
      },
      { id: adminUser._id.toString(), role: "admin" },
    );
    expect(updatedPo.purchase.grandTotal).toBe(6490000); // ₹64,900.00 in paise
    expect(updatedPo.purchase.vendorGstin).toBe("27AABCU9603R1ZM");
    expect(updatedPo.purchase.partNumber).toBe("LAT-5440-I7-PRO");
    expect(updatedPo.purchase.warrantyMonths).toBe(36);
    expect(updatedPo.purchase.warrantyEndDate).toBeTruthy();

    await receiveStock(
      {
        product: laptop!._id.toString(),
        quantity: 1,
        purchaseId: assetPo.purchase._id.toString(),
      },
      { id: adminUser._id.toString(), role: "admin" },
    );

    const registeredAsset = await Asset.findOne({ serialNumber: "SN-AUTO-5440-01" }).lean();
    expect(registeredAsset).toBeTruthy();
    expect(registeredAsset?.partNumber).toBe("LAT-5440-I7-PRO");
    const warrantyRec = await WarrantyRecord.findOne({ asset: registeredAsset!._id }).lean();
    expect(warrantyRec).toBeTruthy();
  });
});
