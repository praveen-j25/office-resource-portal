import mongoose, { Schema, Document, Model } from "mongoose";

export interface IInventoryBatch extends Document {
  product: mongoose.Types.ObjectId;
  batchNumber: string;
  quantity: number;
  manufacturingDate?: Date;
  expiryDate?: Date;
  supplier?: mongoose.Types.ObjectId;
  purchaseReference?: mongoose.Types.ObjectId;
  receivedDate: Date;
  isBlocked: boolean;
  blockReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryBatchSchema = new Schema<IInventoryBatch>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    batchNumber: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    manufacturingDate: { type: Date },
    expiryDate: { type: Date, index: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Vendor" },
    purchaseReference: { type: Schema.Types.ObjectId, ref: "Purchase" },
    receivedDate: { type: Date, default: Date.now },
    isBlocked: { type: Boolean, default: false, index: true },
    blockReason: { type: String },
  },
  { timestamps: true },
);

InventoryBatchSchema.index({ product: 1, batchNumber: 1 }, { unique: true });

export const InventoryBatch: Model<IInventoryBatch> =
  mongoose.models.InventoryBatch ||
  mongoose.model<IInventoryBatch>("InventoryBatch", InventoryBatchSchema);

export default InventoryBatch;
