import mongoose, { Schema, Document, Model } from "mongoose";

export type ReportType =
  | "monthly"
  | "stock"
  | "purchases"
  | "warranty"
  | "requests";
export type ReportFormat = "pdf" | "excel";

export interface IScheduledReport extends Document {
  name: string;
  type: ReportType;
  format: ReportFormat;
  recipients: mongoose.Types.ObjectId[];
  filters: Record<string, unknown>;
  schedule: "daily" | "weekly" | "monthly" | "yearly";
  isActive: boolean;
  lastSent?: Date;
  nextRun?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ScheduledReportSchema = new Schema<IScheduledReport>(
  {
    name: { type: String, required: true },
    type: {
      type: String,
      enum: ["monthly", "stock", "purchases", "warranty", "requests"],
      required: true,
    },
    format: {
      type: String,
      enum: ["pdf", "excel"],
      required: true,
    },
    recipients: [{ type: Schema.Types.ObjectId, ref: "User" }],
    filters: { type: Schema.Types.Mixed, default: {} },
    schedule: {
      type: String,
      enum: ["daily", "weekly", "monthly", "yearly"],
      required: true,
    },
    isActive: { type: Boolean, default: true },
    lastSent: { type: Date },
    nextRun: { type: Date },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

ScheduledReportSchema.index({ nextRun: 1, isActive: 1 });

export const ScheduledReport: Model<IScheduledReport> =
  mongoose.models.ScheduledReport ||
  mongoose.model<IScheduledReport>("ScheduledReport", ScheduledReportSchema);

export default ScheduledReport;
