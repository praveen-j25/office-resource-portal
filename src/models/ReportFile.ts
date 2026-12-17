import mongoose, { Schema, Document, Model } from "mongoose";

export interface IReportFile extends Document {
  reportId: string;
  name: string;
  type:
    | "monthly"
    | "stock"
    | "purchases"
    | "warranty"
    | "requests"
    | "vendors"
    | "audit";
  format: "pdf" | "excel" | "json";
  filters?: Record<string, unknown>;
  generatedBy?: mongoose.Types.ObjectId;
  scheduledReport?: mongoose.Types.ObjectId;
  fileSize?: number;
  summary?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const ReportFileSchema = new Schema<IReportFile>(
  {
    reportId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "monthly",
        "stock",
        "purchases",
        "warranty",
        "requests",
        "vendors",
        "audit",
      ],
      required: true,
      index: true,
    },
    format: {
      type: String,
      enum: ["pdf", "excel", "json"],
      required: true,
    },
    filters: { type: Schema.Types.Mixed, default: {} },
    generatedBy: { type: Schema.Types.ObjectId, ref: "User", index: true },
    scheduledReport: { type: Schema.Types.ObjectId, ref: "ScheduledReport" },
    fileSize: { type: Number },
    summary: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

ReportFileSchema.index({ createdAt: -1 });

export const ReportFile: Model<IReportFile> =
  mongoose.models.ReportFile ||
  mongoose.model<IReportFile>("ReportFile", ReportFileSchema);

export default ReportFile;
