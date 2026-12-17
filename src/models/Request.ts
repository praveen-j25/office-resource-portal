import mongoose, { Schema, Document, Model } from "mongoose";

export type RequestStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "purchase_pending"
  | "purchase_in_progress"
  | "received"
  | "ready_for_issue"
  | "issued"
  | "completed"
  | "cancelled";

export interface IRequest extends Document {
  requestId: string;
  employee: mongoose.Types.ObjectId;
  department?: mongoose.Types.ObjectId;
  product: mongoose.Types.ObjectId;
  quantity: number;
  requestDate: Date;
  requiredDate?: Date;
  reason: string;
  remarks?: string;
  attachment?: string;
  status: RequestStatus;
  approvedBy?: mongoose.Types.ObjectId;
  rejectedBy?: mongoose.Types.ObjectId;
  rejectionReason?: string;
  internalRemarks?: string;
  purchase?: mongoose.Types.ObjectId;
  statusHistory: {
    status: RequestStatus;
    changedBy: mongoose.Types.ObjectId;
    changedAt: Date;
    remarks?: string;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const STATUS_ENUM: RequestStatus[] = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "purchase_pending",
  "purchase_in_progress",
  "received",
  "ready_for_issue",
  "issued",
  "completed",
  "cancelled",
];

const RequestSchema = new Schema<IRequest>(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    department: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      index: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    requestDate: { type: Date, default: Date.now },
    requiredDate: { type: Date },
    reason: { type: String, required: true, trim: true },
    remarks: { type: String, trim: true },
    attachment: { type: String },
    status: {
      type: String,
      enum: STATUS_ENUM,
      default: "submitted",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    rejectedBy: { type: Schema.Types.ObjectId, ref: "User" },
    rejectionReason: { type: String },
    internalRemarks: { type: String },
    purchase: { type: Schema.Types.ObjectId, ref: "Purchase" },
    statusHistory: [
      {
        status: { type: String, enum: STATUS_ENUM, required: true },
        changedBy: { type: Schema.Types.ObjectId, ref: "User" },
        changedAt: { type: Date, default: Date.now },
        remarks: { type: String },
      },
    ],
  },
  { timestamps: true },
);

RequestSchema.index({ employee: 1, status: 1 });
RequestSchema.index({ status: 1, createdAt: -1 });
RequestSchema.index({ department: 1, createdAt: -1 });

export const Request: Model<IRequest> =
  mongoose.models.Request || mongoose.model<IRequest>("Request", RequestSchema);

export default Request;
