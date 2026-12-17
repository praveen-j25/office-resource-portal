import mongoose, { Schema, Document, Model } from "mongoose";

export interface IInventory extends Document {
  product: mongoose.Types.ObjectId;
  openingStock: number;
  receivedStock: number;
  issuedStock: number;
  returnedStock: number;
  damagedStock: number;
  adjustmentStock: number;
  availableStock: number;
  reservedStock: number;
  createdAt: Date;
  updatedAt: Date;
}

const InventorySchema = new Schema<IInventory>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      unique: true,
    },
    openingStock: { type: Number, default: 0, min: 0 },
    receivedStock: { type: Number, default: 0, min: 0 },
    issuedStock: { type: Number, default: 0, min: 0 },
    returnedStock: { type: Number, default: 0, min: 0 },
    damagedStock: { type: Number, default: 0, min: 0 },
    adjustmentStock: { type: Number, default: 0 },
    availableStock: { type: Number, default: 0, min: 0 },
    reservedStock: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export const Inventory: Model<IInventory> =
  mongoose.models.Inventory ||
  mongoose.model<IInventory>("Inventory", InventorySchema);

export default Inventory;
