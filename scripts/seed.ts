import crypto from "crypto";
import path from "path";
import argon2 from "argon2";
import mongoose from "mongoose";
import dbConnect from "../src/lib/db/mongodb";
import {
  Role,
  Permission,
  Department,
  User,
  Category,
  Product,
  Inventory,
  StockMovement,
} from "../src/models";

try {
  process.loadEnvFile(path.resolve(process.cwd(), ".env.local"));
} catch {
  // .env.local may not exist in test/CI environments
}

const PERMISSION_DEFS = [
  { action: "read", resource: "dashboard", description: "View dashboard" },
  { action: "create", resource: "users", description: "Create employees" },
  { action: "read", resource: "users", description: "View users" },
  { action: "update", resource: "users", description: "Update employees" },
  { action: "create", resource: "products", description: "Create products" },
  { action: "read", resource: "products", description: "View products" },
  { action: "update", resource: "products", description: "Update products" },
  { action: "create", resource: "requests", description: "Submit requests" },
  { action: "read", resource: "requests", description: "View requests" },
  { action: "update", resource: "requests", description: "Update requests" },
  { action: "approve", resource: "requests", description: "Approve or reject requests" },
  { action: "create", resource: "purchases", description: "Create purchases" },
  { action: "read", resource: "purchases", description: "View purchases" },
  { action: "update", resource: "purchases", description: "Update purchases" },
  { action: "purchase", resource: "purchases", description: "Execute purchases" },
  { action: "read", resource: "inventory", description: "View inventory" },
  { action: "update", resource: "inventory", description: "Update inventory" },
  { action: "issue", resource: "inventory", description: "Issue stock" },
  { action: "create", resource: "assets", description: "Create assets" },
  { action: "read", resource: "assets", description: "View assets" },
  { action: "update", resource: "assets", description: "Update assets" },
  { action: "issue", resource: "assets", description: "Assign assets" },
  { action: "read", resource: "reports", description: "View reports" },
  { action: "download", resource: "reports", description: "Download reports" },
  { action: "read", resource: "audit_logs", description: "View audit logs" },
] as const;

const DEPARTMENTS = [
  { name: "Administration", code: "ADMIN", description: "Office administration & facilities" },
  { name: "Finance & Accounts", code: "FIN", description: "Accounting, billing & GST compliance" },
  { name: "Information Technology", code: "IT", description: "IT infrastructure & support" },
  { name: "Human Resources", code: "HR", description: "People operations & onboarding" },
  { name: "Operations Support", code: "OPS", description: "Internal branch coordination desk" },
  { name: "Procurement", code: "PROC", description: "Office procurement & vendor relations" },
  { name: "Legal & Compliance", code: "LEGAL", description: "Corporate legal & compliance" },
];

const CATEGORIES = [
  { name: "Electronics", code: "ELEC", description: "IT hardware, monitors, printers & peripherals" },
  { name: "Office Furniture", code: "FURN", description: "Chairs, desks & storage cabinets" },
  { name: "Stationery", code: "STAT", description: "Paper, pens, files, notebooks & toners" },
  { name: "Other Office Supplies", code: "SUPP", description: "Batteries, cleaning & electrical supplies" },
];

const INITIAL_PRODUCTS = [
  { code: "ELEC-MON-24", name: 'Dell 24" IPS Monitor', cat: "ELEC", uom: "pcs", min: 5, reorder: 8, type: "fixed_asset", stock: 12 },
  { code: "ELEC-LAP-01", name: "Business Laptop 14-inch", cat: "ELEC", uom: "pcs", min: 3, reorder: 5, type: "fixed_asset", stock: 6 },
  { code: "ELEC-DSK-01", name: "Office Desktop Workstation", cat: "ELEC", uom: "pcs", min: 2, reorder: 4, type: "fixed_asset", stock: 5 },
  { code: "ELEC-KBD-01", name: "Wireless Keyboard", cat: "ELEC", uom: "pcs", min: 10, reorder: 15, type: "consumable", stock: 25 },
  { code: "ELEC-MSE-01", name: "Wireless Optical Mouse", cat: "ELEC", uom: "pcs", min: 10, reorder: 15, type: "consumable", stock: 30 },
  { code: "ELEC-PRT-01", name: "Laser Multifunction Printer", cat: "ELEC", uom: "pcs", min: 1, reorder: 2, type: "fixed_asset", stock: 3 },
  { code: "ELEC-UPS-01", name: "APC 600VA UPS", cat: "ELEC", uom: "pcs", min: 4, reorder: 6, type: "fixed_asset", stock: 8 },
  { code: "ELEC-HDP-01", name: "USB Noise-Cancelling Headset", cat: "ELEC", uom: "pcs", min: 5, reorder: 10, type: "consumable", stock: 14 },
  { code: "FURN-CHR-01", name: "Ergonomic Office Chair", cat: "FURN", uom: "pcs", min: 5, reorder: 8, type: "fixed_asset", stock: 10 },
  { code: "FURN-DSK-01", name: "Modular Work Desk", cat: "FURN", uom: "pcs", min: 2, reorder: 4, type: "fixed_asset", stock: 4 },
  { code: "FURN-CAB-01", name: "Steel Storage Cabinet", cat: "FURN", uom: "pcs", min: 2, reorder: 3, type: "fixed_asset", stock: 3 },
  { code: "STAT-PPR-A4", name: "A4 Copy Paper (500 Sheets)", cat: "STAT", uom: "ream", min: 20, reorder: 35, type: "consumable", stock: 60 },
  { code: "STAT-PEN-01", name: "Ballpoint Pens (Box of 20)", cat: "STAT", uom: "box", min: 10, reorder: 15, type: "consumable", stock: 24 },
  { code: "STAT-FIL-01", name: "Arch Lever Box Files", cat: "STAT", uom: "pcs", min: 15, reorder: 25, type: "consumable", stock: 40 },
  { code: "STAT-TNR-BK", name: "Laser Printer Toner (Black)", cat: "STAT", uom: "pcs", min: 4, reorder: 8, type: "batch_tracked", stock: 10 },
  { code: "SUPP-BAT-AA", name: "Alkaline AA Batteries (Pack of 10)", cat: "SUPP", uom: "pack", min: 6, reorder: 10, type: "batch_tracked", stock: 15 },
  { code: "SUPP-CLN-01", name: "Surface Disinfectant Cleaner 1L", cat: "SUPP", uom: "bottle", min: 8, reorder: 12, type: "batch_tracked", stock: 18 },
  { code: "SUPP-EXT-01", name: "4-Socket Surge Protector", cat: "SUPP", uom: "pcs", min: 5, reorder: 8, type: "consumable", stock: 12 },
] as const;

function resolveInitialPassword(): { password: string; generated: boolean } {
  const cliArg = process.argv.find((a) => a.startsWith("--password="));
  if (cliArg) {
    return { password: cliArg.split("=").slice(1).join("="), generated: false };
  }
  if (process.env.SEED_INITIAL_PASSWORD) {
    return { password: process.env.SEED_INITIAL_PASSWORD, generated: false };
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SEED_INITIAL_PASSWORD environment variable is required in production.",
    );
  }
  // Generate a random development password when none is supplied
  const generated = `Portal#${crypto.randomBytes(6).toString("hex")}`;
  return { password: generated, generated: true };
}

export async function runSeed() {
  const { password: plainPassword, generated } = resolveInitialPassword();
  const passwordHash = await argon2.hash(plainPassword, {
    type: argon2.argon2id,
  });

  await dbConnect();

  // 1. Permissions
  const permDocs = [];
  for (const def of PERMISSION_DEFS) {
    const doc = await Permission.findOneAndUpdate(
      { action: def.action, resource: def.resource },
      { $setOnInsert: def },
      { upsert: true, new: true },
    );
    permDocs.push(doc);
  }

  const readOnlyPerms = permDocs
    .filter((p) => p.action === "read" || p.action === "download")
    .map((p) => p._id);
  const allPerms = permDocs.map((p) => p._id);
  const employeePerms = permDocs
    .filter(
      (p) =>
        (p.resource === "dashboard" && p.action === "read") ||
        (p.resource === "products" && p.action === "read") ||
        (p.resource === "requests" && (p.action === "create" || p.action === "read")) ||
        (p.resource === "assets" && p.action === "read"),
    )
    .map((p) => p._id);

  // 2. Roles (exactly 3)
  const mdRole = await Role.findOneAndUpdate(
    { name: "super_admin" },
    {
      $set: {
        description: "Managing Director - Organization-wide read-only access",
        isSystem: true,
        permissions: readOnlyPerms,
      },
    },
    { upsert: true, new: true },
  );

  const adminRole = await Role.findOneAndUpdate(
    { name: "admin" },
    {
      $set: {
        description: "Administrator - Operational management",
        isSystem: true,
        permissions: allPerms,
      },
    },
    { upsert: true, new: true },
  );

  const employeeRole = await Role.findOneAndUpdate(
    { name: "employee" },
    {
      $set: {
        description: "Employee - Product requests and own asset view",
        isSystem: true,
        permissions: employeePerms,
      },
    },
    { upsert: true, new: true },
  );

  // 3. Departments (7)
  const deptMap = new Map<string, mongoose.Types.ObjectId>();
  for (const d of DEPARTMENTS) {
    const doc = await Department.findOneAndUpdate(
      { code: d.code },
      { $setOnInsert: d },
      { upsert: true, new: true },
    );
    deptMap.set(d.code, doc._id as mongoose.Types.ObjectId);
  }
  const deptIds = Array.from(deptMap.values());

  // 4. Users: 3 MDs + 5 Admins + 37 Employees = 45 users
  let createdUsers = 0;

  for (let i = 1; i <= 3; i++) {
    const res = await User.updateOne(
      { username: `md${i}` },
      {
        $setOnInsert: {
          employeeId: `EMP-MD-00${i}`,
          username: `md${i}`,
          email: `md${i}@company.local`,
          password: passwordHash,
          role: mdRole._id,
          department: deptMap.get("ADMIN"),
          firstName: "Managing",
          lastName: `Director ${i}`,
          designation: "Managing Director",
          joiningDate: new Date("2020-01-01"),
          isActive: true,
          emailVerified: true,
          mustChangePassword: true,
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount > 0) createdUsers++;
  }

  let primaryAdminId: mongoose.Types.ObjectId | undefined;
  for (let i = 1; i <= 5; i++) {
    const doc = await User.findOneAndUpdate(
      { username: `admin${i}` },
      {
        $setOnInsert: {
          employeeId: `EMP-ADM-00${i}`,
          username: `admin${i}`,
          email: `admin${i}@company.local`,
          password: passwordHash,
          role: adminRole._id,
          department: deptMap.get(i <= 2 ? "ADMIN" : i <= 4 ? "PROC" : "IT"),
          firstName: "Office",
          lastName: `Admin ${i}`,
          designation: "Resource Administrator",
          joiningDate: new Date("2022-04-01"),
          isActive: true,
          emailVerified: true,
          mustChangePassword: true,
        },
      },
      { upsert: true, new: true },
    );
    if (i === 1) primaryAdminId = doc._id as mongoose.Types.ObjectId;
  }

  for (let i = 1; i <= 37; i++) {
    const empCode = `EMP-${String(i).padStart(3, "0")}`;
    const deptId = deptIds[(i - 1) % deptIds.length];
    const res = await User.updateOne(
      { username: `emp${i}` },
      {
        $setOnInsert: {
          employeeId: empCode,
          username: `emp${i}`,
          email: `emp${i}@company.local`,
          password: passwordHash,
          role: employeeRole._id,
          department: deptId,
          firstName: "Employee",
          lastName: `#${String(i).padStart(2, "0")}`,
          designation: "Office Staff",
          joiningDate: new Date("2024-01-15"),
          isActive: true,
          emailVerified: true,
          mustChangePassword: true,
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount > 0) createdUsers++;
  }

  // 5. Categories
  const catMap = new Map<string, mongoose.Types.ObjectId>();
  for (const c of CATEGORIES) {
    const doc = await Category.findOneAndUpdate(
      { code: c.code },
      { $setOnInsert: c },
      { upsert: true, new: true },
    );
    catMap.set(c.code, doc._id as mongoose.Types.ObjectId);
  }

  // 6. Products + Initial Inventory
  for (let idx = 0; idx < INITIAL_PRODUCTS.length; idx++) {
    const p = INITIAL_PRODUCTS[idx];
    const categoryId = catMap.get(p.cat)!;
    const product = await Product.findOneAndUpdate(
      { productCode: p.code },
      {
        $setOnInsert: {
          productId: `PRD-${String(idx + 1).padStart(4, "0")}`,
          name: p.name,
          productCode: p.code,
          category: categoryId,
          unitOfMeasurement: p.uom,
          minimumStockLevel: p.min,
          reorderLevel: p.reorder,
          trackingType: p.type,
          isActive: true,
        },
      },
      { upsert: true, new: true },
    );

    const existingInv = await Inventory.findOne({ product: product._id });
    if (!existingInv) {
      await Inventory.create({
        product: product._id,
        openingStock: p.stock,
        availableStock: p.stock,
      });
      if (primaryAdminId) {
        await StockMovement.create({
          movementId: `MOV-OPEN-${p.code}`,
          product: product._id,
          movementType: "opening",
          quantity: p.stock,
          previousQuantity: 0,
          newQuantity: p.stock,
          performedBy: primaryAdminId,
          remarks: "Initial opening stock seed",
        });
      }
    }
  }

  const totalUsers = await User.countDocuments();
  console.log(
    `Seed complete. Total users in DB: ${totalUsers} (newly inserted in this run: ${createdUsers}).`,
  );
  if (generated) {
    console.log(
      `Generated one-time development seed password for new accounts: ${plainPassword}`,
    );
  }
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await mongoose.disconnect();
      process.exit(1);
    });
}
