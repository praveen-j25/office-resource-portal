import mongoose, { Schema, Document, Model } from "mongoose";

export interface IInvoice extends Document {
  invoiceId: string;
  purchase: mongoose.Types.ObjectId;
  vendor: mongoose.Types.ObjectId;
  invoiceNumber: string;
  invoiceDate: Date;
  fileUrl: string;
  fileKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  storageProvider: "cloudinary" | "local";
  fileData?: string; // base64 private fallback when external object storage is unconfigured in dev
  amount: number; // paise
  gstAmount: number; // paise
  status: "pending" | "paid" | "partial" | "overdue";
  uploadedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceSchema = new Schema<IInvoice>(
  {
    invoiceId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    purchase: {
      type: Schema.Types.ObjectId,
      ref: "Purchase",
      required: true,
      index: true,
    },
    vendor: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    invoiceDate: { type: Date, required: true },
    fileUrl: { type: String, required: true },
    fileKey: { type: String, required: true },
    originalName: { type: String, default: "invoice.pdf" },
    mimeType: { type: String, default: "application/pdf" },
    size: { type: Number, default: 0 },
    storageProvider: {
      type: String,
      enum: ["cloudinary", "local"],
      default: "local",
    },
    fileData: { type: String, select: false },
    amount: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["pending", "paid", "partial", "overdue"],
      default: "pending",
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

export const Invoice: Model<IInvoice> =
  mongoose.models.Invoice || mongoose.model<IInvoice>("Invoice", InvoiceSchema);

export default Invoice;
