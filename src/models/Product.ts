import mongoose, { Schema, Document, Model } from "mongoose";

export type TrackingType = "consumable" | "fixed_asset" | "batch_tracked";

export interface IProduct extends Document {
  productId: string;
  name: string;
  productCode: string;
  partNumber?: string;
  brand?: string;
  category: mongoose.Types.ObjectId;
  description?: string;
  image?: string;
  unitOfMeasurement: string;
  minimumStockLevel: number;
  reorderLevel: number;
  trackingType: TrackingType;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    productId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true, index: true },
    productCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    partNumber: { type: String, trim: true, uppercase: true, index: true },
    brand: { type: String, trim: true },
    category: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    description: { type: String },
    image: { type: String },
    unitOfMeasurement: { type: String, required: true, default: "pcs" },
    minimumStockLevel: { type: Number, default: 0, min: 0 },
    reorderLevel: { type: Number, default: 0, min: 0 },
    trackingType: {
      type: String,
      enum: ["consumable", "fixed_asset", "batch_tracked"],
      required: true,
      default: "consumable",
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

export const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);

export default Product;
