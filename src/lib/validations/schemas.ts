import { z } from "zod";
import { isValidGSTIN } from "@/lib/utils";

export const createEmployeeSchema = z.object({
  employeeId: z.string().trim().min(2, "Employee ID is required").max(30),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username may only contain letters, numbers, . _ -"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  department: z.string().trim().optional().or(z.literal("")),
  designation: z.string().trim().max(80).optional().or(z.literal("")),
  joiningDate: z.string().optional().or(z.literal("")),
  isActive: z.boolean().optional().default(true),
  role: z.string().optional().default("employee"),
});

export const updateEmployeeSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  department: z.string().trim().optional().or(z.literal("")),
  designation: z.string().trim().max(80).optional().or(z.literal("")),
  joiningDate: z.string().optional().or(z.literal("")),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(15),
  description: z.string().trim().max(250).optional(),
  isActive: z.boolean().optional().default(true),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(15),
  description: z.string().trim().max(250).optional(),
  isActive: z.boolean().optional().default(true),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(120),
  productCode: z.string().trim().min(2, "Product code is required").max(40),
  partNumber: z.string().trim().max(60).optional().or(z.literal("")),
  brand: z.string().trim().max(60).optional().or(z.literal("")),
  category: z.string().trim().min(1, "Category is required"),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim().optional(),
  unitOfMeasurement: z.string().trim().min(1).max(20).default("pcs"),
  minimumStockLevel: z.coerce.number().int().min(0).default(0),
  reorderLevel: z.coerce.number().int().min(0).default(0),
  trackingType: z
    .enum(["consumable", "fixed_asset", "batch_tracked"])
    .default("consumable"),
  isActive: z.boolean().optional().default(true),
});

export const createRequestSchema = z.object({
  product: z.string().trim().min(1, "Product is required"),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  requiredDate: z.string().optional().or(z.literal("")),
  reason: z.string().trim().min(3, "Reason is required").max(500),
  remarks: z.string().trim().max(500).optional(),
  attachment: z.string().trim().optional(),
});

export const updateRequestStatusSchema = z.object({
  status: z.enum([
    "under_review",
    "approved",
    "rejected",
    "purchase_pending",
    "purchase_in_progress",
    "received",
    "ready_for_issue",
    "issued",
    "completed",
    "cancelled",
  ]),
  rejectionReason: z.string().trim().max(500).optional(),
  internalRemarks: z.string().trim().max(500).optional(),
});

export const vendorSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(150),
  contactPerson: z.string().trim().max(100).optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  gstin: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || isValidGSTIN(val), {
      message: "Invalid Indian GSTIN format (expected 15-character GSTIN)",
    }),
  isActive: z.boolean().optional().default(true),
});

export const createPurchaseSchema = z
  .object({
    request: z.string().trim().optional().or(z.literal("")),
    purchaseJustification: z.string().trim().max(500).optional().or(z.literal("")),
    department: z.string().trim().optional().or(z.literal("")),
    vendor: z.string().trim().min(1, "Vendor is required"),
    vendorGstin: z
      .string()
      .trim()
      .optional()
      .or(z.literal(""))
      .refine((val) => !val || isValidGSTIN(val), {
        message: "Invalid Indian GSTIN format (expected 15-character GSTIN)",
      }),
    product: z.string().trim().min(1, "Product is required"),
    partNumber: z.string().trim().max(60).optional().or(z.literal("")),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
    unitPriceRupees: z.coerce.number().min(0, "Unit price cannot be negative"),
    discountRupees: z.coerce.number().min(0).default(0),
    gstType: z.enum(["cgst_sgst", "igst"]),
    gstRate: z.coerce.number().min(0).max(100),
    otherChargesRupees: z.coerce.number().min(0).default(0),
    paidAmountRupees: z.coerce.number().min(0).optional(),
    paymentStatus: z
      .enum(["pending", "paid", "partially_paid", "failed"])
      .default("pending"),
    paymentMethod: z.string().trim().max(50).optional(),
    paymentReference: z.string().trim().max(100).optional(),
    invoiceNumber: z.string().trim().max(80).optional(),
    invoiceDate: z.string().optional().or(z.literal("")),
    purchaseDate: z.string().optional().or(z.literal("")),
    warrantyMonths: z.coerce.number().int().min(0).max(240).optional(),
    warrantyStartDate: z.string().optional().or(z.literal("")),
    warrantyEndDate: z.string().optional().or(z.literal("")),
    warrantyNotes: z.string().trim().max(300).optional(),
    serialNumbers: z.array(z.string().trim().min(1)).optional(),
    status: z
      .enum(["draft", "ordered", "partially_received", "received", "cancelled"])
      .default("ordered"),
    remarks: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => Boolean(data.request) || Boolean(data.purchaseJustification && data.purchaseJustification.length >= 5),
    {
      message:
        "Purchase must be linked to an approved request or include an administrative justification (min 5 chars)",
      path: ["purchaseJustification"],
    },
  );

export const receiveStockSchema = z.object({
  product: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1),
  purchaseId: z.string().trim().optional().or(z.literal("")),
  batchNumber: z.string().trim().optional().or(z.literal("")),
  manufacturingDate: z.string().optional().or(z.literal("")),
  expiryDate: z.string().optional().or(z.literal("")),
  supplier: z.string().trim().optional().or(z.literal("")),
  remarks: z.string().trim().max(500).optional(),
});

export const issueStockSchema = z.object({
  product: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1),
  requestId: z.string().trim().optional().or(z.literal("")),
  batchId: z.string().trim().optional().or(z.literal("")),
  remarks: z.string().trim().max(500).optional(),
});

export const adjustStockSchema = z.object({
  product: z.string().trim().min(1),
  movementType: z.enum(["returned", "damaged", "adjustment"]),
  quantityDelta: z.coerce.number().int().refine((n) => n !== 0, {
    message: "Adjustment quantity cannot be 0",
  }),
  referenceId: z.string().trim().optional().or(z.literal("")),
  remarks: z.string().trim().min(3, "Remarks are required for stock adjustments").max(500),
});

export const createAssetSchema = z.object({
  product: z.string().trim().min(1, "Product is required"),
  serialNumber: z.string().trim().min(2, "Serial number is required").max(80),
  partNumber: z.string().trim().max(60).optional().or(z.literal("")),
  brand: z.string().trim().max(80).optional(),
  model: z.string().trim().max(80).optional(),
  purchaseDate: z.string().optional().or(z.literal("")),
  purchaseCostRupees: z.coerce.number().min(0).optional(),
  invoiceReference: z.string().trim().max(80).optional(),
  warrantyStartDate: z.string().optional().or(z.literal("")),
  warrantyEndDate: z.string().optional().or(z.literal("")),
  assignedEmployee: z.string().trim().optional().or(z.literal("")),
  department: z.string().trim().optional().or(z.literal("")),
  condition: z.enum(["new", "good", "fair", "poor", "damaged"]).default("new"),
  location: z.string().trim().max(120).optional(),
});

export const updateAssetSchema = z.object({
  action: z
    .enum(["assign", "return", "repair", "complete_repair", "replace", "update"])
    .default("update"),
  assignedEmployee: z.string().trim().optional().or(z.literal("")),
  department: z.string().trim().optional().or(z.literal("")),
  condition: z.enum(["new", "good", "fair", "poor", "damaged"]).optional(),
  location: z.string().trim().max(120).optional(),
  remarks: z.string().trim().max(500).optional(),
  repairIssue: z.string().trim().max(300).optional(),
  repairResolution: z.string().trim().max(300).optional(),
  repairCostRupees: z.coerce.number().min(0).optional(),
  replacementSerialNumber: z.string().trim().max(80).optional(),
  warrantyEndDate: z.string().optional().or(z.literal("")),
});
