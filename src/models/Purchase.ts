import mongoose, { Schema, Document, Model } from "mongoose";

export type PurchaseStatus =
  | "draft"
  | "ordered"
  | "partially_received"
  | "received"
  | "cancelled";
export type PaymentStatus = "pending" | "paid" | "partially_paid" | "failed";
export type GstType = "cgst_sgst" | "igst";

export interface IPurchase extends Document {
  purchaseId: string;
  request?: mongoose.Types.ObjectId;
  purchaseJustification?: string;
  department?: mongoose.Types.ObjectId;
  vendor: mongoose.Types.ObjectId;
  vendorGstin?: string;
  product: mongoose.Types.ObjectId;
  partNumber?: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number; // in paise
  discount: number; // in paise
  taxableAmount: number; // in paise
  gstType: GstType;
  gstRate: number; // percentage (e.g., 18 for 18%)
  cgstAmount: number; // in paise
  sgstAmount: number; // in paise
  igstAmount: number; // in paise
  otherCharges: number; // in paise
  grandTotal: number; // in paise
  paidAmount: number; // in paise
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentReference?: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  purchaseDate: Date;
  invoiceAttachment?: string;
  warrantyStartDate?: Date;
  warrantyEndDate?: Date;
  warrantyMonths?: number;
  warrantyNotes?: string;
  serialNumbers?: string[];
  status: PurchaseStatus;
  remarks?: string;
  isReversal: boolean;
  reversedPurchase?: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseSchema = new Schema<IPurchase>(
  {
    purchaseId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    request: { type: Schema.Types.ObjectId, ref: "Request", index: true },
    purchaseJustification: { type: String, trim: true },
    department: { type: Schema.Types.ObjectId, ref: "Department", index: true },
    vendor: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    vendorGstin: { type: String, trim: true, uppercase: true },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    partNumber: { type: String, trim: true, uppercase: true },
    quantity: { type: Number, required: true, min: 1 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    gstType: {
      type: String,
      enum: ["cgst_sgst", "igst"],
      required: true,
    },
    gstRate: { type: Number, required: true, min: 0, max: 100 },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },
    otherCharges: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "partially_paid", "failed"],
      default: "pending",
      index: true,
    },
    paymentMethod: { type: String },
    paymentReference: { type: String },
    invoiceNumber: { type: String, trim: true, index: true },
    invoiceDate: { type: Date },
    purchaseDate: { type: Date, default: Date.now, index: true },
    invoiceAttachment: { type: String },
    warrantyStartDate: { type: Date },
    warrantyEndDate: { type: Date },
    warrantyMonths: { type: Number, min: 0 },
    warrantyNotes: { type: String, trim: true },
    serialNumbers: [{ type: String, trim: true }],
    status: {
      type: String,
      enum: ["draft", "ordered", "partially_received", "received", "cancelled"],
      default: "ordered",
      index: true,
    },
    remarks: { type: String },
    isReversal: { type: Boolean, default: false },
    reversedPurchase: { type: Schema.Types.ObjectId, ref: "Purchase" },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

PurchaseSchema.index({ vendor: 1, purchaseDate: -1 });
PurchaseSchema.index({ purchaseDate: -1, status: 1 });

export const Purchase: Model<IPurchase> =
  mongoose.models.Purchase || mongoose.model<IPurchase>("Purchase", PurchaseSchema);

export default Purchase;
