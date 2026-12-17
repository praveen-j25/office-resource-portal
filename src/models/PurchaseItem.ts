import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPurchaseItem extends Document {
  purchase: mongoose.Types.ObjectId;
  product: mongoose.Types.ObjectId;
  quantity: number;
  unitPrice: number; // paise
  total: number; // paise
  receivedQuantity: number;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseItemSchema = new Schema<IPurchaseItem>(
  {
    purchase: {
      type: Schema.Types.ObjectId,
      ref: "Purchase",
      required: true,
      index: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export const PurchaseItem: Model<IPurchaseItem> =
  mongoose.models.PurchaseItem ||
  mongoose.model<IPurchaseItem>("PurchaseItem", PurchaseItemSchema);

export default PurchaseItem;
