import mongoose, { Schema, Model } from "mongoose";

export type AssetCondition = "new" | "good" | "fair" | "poor" | "damaged";
export type AssetStatus =
  | "available"
  | "assigned"
  | "under_repair"
  | "replaced"
  | "retired";
export type WarrantyStatus =
  | "active"
  | "expiring_soon"
  | "expired"
  | "under_repair"
  | "replaced";

export interface IAsset {
  _id: mongoose.Types.ObjectId;
  assetId: string;
  product: mongoose.Types.ObjectId;
  serialNumber: string;
  partNumber?: string;
  brand?: string;
  model?: string;
  purchaseDate?: Date;
  purchaseCost?: number; // paise
  invoiceReference?: string;
  warrantyStartDate?: Date;
  warrantyEndDate?: Date;
  warrantyStatus: WarrantyStatus;
  warrantyRecord?: mongoose.Types.ObjectId;
  assignedEmployee?: mongoose.Types.ObjectId;
  department?: mongoose.Types.ObjectId;
  condition: AssetCondition;
  status: AssetStatus;
  location?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AssetSchema = new Schema<IAsset>(
  {
    assetId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    serialNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    partNumber: { type: String, trim: true, uppercase: true },
    brand: { type: String, trim: true },
    model: { type: String, trim: true },
    purchaseDate: { type: Date },
    purchaseCost: { type: Number, min: 0 },
    invoiceReference: { type: String, trim: true },
    warrantyStartDate: { type: Date },
    warrantyEndDate: { type: Date, index: true },
    warrantyStatus: {
      type: String,
      enum: ["active", "expiring_soon", "expired", "under_repair", "replaced"],
      default: "active",
      index: true,
    },
    warrantyRecord: { type: Schema.Types.ObjectId, ref: "WarrantyRecord" },
    assignedEmployee: { type: Schema.Types.ObjectId, ref: "User", index: true },
    department: { type: Schema.Types.ObjectId, ref: "Department", index: true },
    condition: {
      type: String,
      enum: ["new", "good", "fair", "poor", "damaged"],
      default: "new",
    },
    status: {
      type: String,
      enum: ["available", "assigned", "under_repair", "replaced", "retired"],
      default: "available",
      index: true,
    },
    location: { type: String },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

export const Asset: Model<IAsset> =
  mongoose.models.Asset || mongoose.model<IAsset>("Asset", AssetSchema);

export default Asset;
