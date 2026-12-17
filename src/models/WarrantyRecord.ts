import mongoose, { Schema, Document, Model } from "mongoose";

export interface IWarrantyRecord extends Document {
  asset: mongoose.Types.ObjectId;
  warrantyStartDate: Date;
  warrantyEndDate: Date;
  status: "active" | "expiring_soon" | "expired" | "under_repair" | "replaced";
  repairHistory: {
    date: Date;
    issue: string;
    resolution: string;
    cost: number; // paise
    performedBy: mongoose.Types.ObjectId;
  }[];
  lastReminderSent?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WarrantyRecordSchema = new Schema<IWarrantyRecord>(
  {
    asset: {
      type: Schema.Types.ObjectId,
      ref: "Asset",
      required: true,
      unique: true,
    },
    warrantyStartDate: { type: Date, required: true },
    warrantyEndDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["active", "expiring_soon", "expired", "under_repair", "replaced"],
      default: "active",
      index: true,
    },
    repairHistory: [
      {
        date: { type: Date, default: Date.now },
        issue: { type: String, required: true },
        resolution: { type: String, default: "Pending" },
        cost: { type: Number, default: 0, min: 0 },
        performedBy: { type: Schema.Types.ObjectId, ref: "User" },
      },
    ],
    lastReminderSent: { type: Date },
  },
  { timestamps: true },
);

export const WarrantyRecord: Model<IWarrantyRecord> =
  mongoose.models.WarrantyRecord ||
  mongoose.model<IWarrantyRecord>("WarrantyRecord", WarrantyRecordSchema);

export default WarrantyRecord;
