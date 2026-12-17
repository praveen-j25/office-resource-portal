import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAssetAssignment extends Document {
  asset: mongoose.Types.ObjectId;
  employee: mongoose.Types.ObjectId;
  assignedDate: Date;
  returnedDate?: Date;
  conditionAtAssignment: string;
  conditionAtReturn?: string;
  remarks?: string;
  assignedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AssetAssignmentSchema = new Schema<IAssetAssignment>(
  {
    asset: {
      type: Schema.Types.ObjectId,
      ref: "Asset",
      required: true,
      index: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedDate: { type: Date, default: Date.now },
    returnedDate: { type: Date },
    conditionAtAssignment: { type: String, default: "good" },
    conditionAtReturn: { type: String },
    remarks: { type: String },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

AssetAssignmentSchema.index({ asset: 1, assignedDate: -1 });

export const AssetAssignment: Model<IAssetAssignment> =
  mongoose.models.AssetAssignment ||
  mongoose.model<IAssetAssignment>("AssetAssignment", AssetAssignmentSchema);

export default AssetAssignment;
