import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAuditLog extends Document {
  userId?: mongoose.Types.ObjectId;
  userRole?: string;
  action: string;
  module: string;
  recordId?: mongoose.Types.ObjectId;
  recordModel?: string;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
  previousValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  success: boolean;
  errorMessage?: string;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    userRole: { type: String },
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    recordId: { type: Schema.Types.ObjectId },
    recordModel: { type: String },
    timestamp: { type: Date, default: Date.now, index: true },
    ipAddress: { type: String },
    userAgent: { type: String },
    previousValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
    success: { type: Boolean, default: true },
    errorMessage: { type: String },
  },
  { timestamps: true },
);

AuditLogSchema.index({ timestamp: -1 });
AuditLogSchema.index({ userId: 1, timestamp: -1 });
AuditLogSchema.index({ module: 1, action: 1 });

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

export default AuditLog;
