import mongoose, { Schema, Document, Model } from "mongoose";

export type NotificationType =
  | "request_submitted"
  | "request_approved"
  | "request_rejected"
  | "request_updated"
  | "purchase_completed"
  | "stock_received"
  | "stock_issued"
  | "low_stock"
  | "expiry_warning"
  | "product_expired"
  | "warranty_warning"
  | "warranty_expired"
  | "employee_created"
  | "scheduled_report";

export interface INotification extends Document {
  recipient: mongoose.Types.ObjectId;
  recipientRole: "super_admin" | "admin" | "employee";
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  dedupKey?: string;
  isRead: boolean;
  readAt?: Date;
  channel: "in_app" | "email" | "realtime";
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    recipientRole: {
      type: String,
      enum: ["super_admin", "admin", "employee"],
      required: true,
    },
    type: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    data: { type: Schema.Types.Mixed },
    dedupKey: { type: String },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    channel: {
      type: String,
      enum: ["in_app", "email", "realtime"],
      default: "in_app",
    },
  },
  { timestamps: true },
);

NotificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ recipient: 1, createdAt: -1 });
NotificationSchema.index(
  { recipient: 1, dedupKey: 1 },
  { unique: true, sparse: true },
);

export const Notification: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>("Notification", NotificationSchema);

export default Notification;
