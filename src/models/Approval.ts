import mongoose, { Schema, Document, Model } from "mongoose";

export interface IApproval extends Document {
  approvalId: string;
  request: mongoose.Types.ObjectId;
  action: "under_review" | "approved" | "rejected";
  performedBy: mongoose.Types.ObjectId;
  previousStatus: string;
  newStatus: string;
  reason?: string;
  internalRemarks?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ApprovalSchema = new Schema<IApproval>(
  {
    approvalId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    request: {
      type: Schema.Types.ObjectId,
      ref: "Request",
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: ["under_review", "approved", "rejected"],
      required: true,
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    previousStatus: { type: String, required: true },
    newStatus: { type: String, required: true },
    reason: { type: String },
    internalRemarks: { type: String },
  },
  { timestamps: true },
);

ApprovalSchema.index({ request: 1, createdAt: -1 });

export const Approval: Model<IApproval> =
  mongoose.models.Approval || mongoose.model<IApproval>("Approval", ApprovalSchema);

export default Approval;
