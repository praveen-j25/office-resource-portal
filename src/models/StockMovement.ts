import mongoose, { Schema, Document, Model } from "mongoose";

export type MovementType =
  | "opening"
  | "received"
  | "issued"
  | "returned"
  | "damaged"
  | "adjustment";

export interface IStockMovement extends Document {
  movementId: string;
  product: mongoose.Types.ObjectId;
  movementType: MovementType;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  referenceId?: mongoose.Types.ObjectId;
  referenceModel?: "Purchase" | "Request" | "StockAdjustment";
  performedBy: mongoose.Types.ObjectId;
  performedAt: Date;
  remarks?: string;
  createdAt: Date;
  updatedAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    movementId: {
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
    movementType: {
      type: String,
      enum: [
        "opening",
        "received",
        "issued",
        "returned",
        "damaged",
        "adjustment",
      ],
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true },
    previousQuantity: { type: Number, required: true },
    newQuantity: { type: Number, required: true },
    referenceId: { type: Schema.Types.ObjectId },
    referenceModel: {
      type: String,
      enum: ["Purchase", "Request", "StockAdjustment"],
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    performedAt: { type: Date, default: Date.now },
    remarks: { type: String },
  },
  { timestamps: true },
);

StockMovementSchema.index({ product: 1, performedAt: -1 });

export const StockMovement: Model<IStockMovement> =
  mongoose.models.StockMovement ||
  mongoose.model<IStockMovement>("StockMovement", StockMovementSchema);

export default StockMovement;
