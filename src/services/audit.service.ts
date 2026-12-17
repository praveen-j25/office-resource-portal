import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import AuditLog from "@/models/AuditLog";
import { toObjectId } from "@/lib/security";

export interface AuditLogInput {
  userId?: string;
  userRole?: string;
  action: string;
  module: string;
  recordId?: string;
  recordModel?: string;
  ipAddress?: string;
  userAgent?: string;
  previousValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  success?: boolean;
  errorMessage?: string;
  session?: mongoose.ClientSession;
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await dbConnect();
    const doc = {
      userId: toObjectId(input.userId),
      userRole: input.userRole,
      action: input.action,
      module: input.module,
      recordId: toObjectId(input.recordId),
      recordModel: input.recordModel,
      timestamp: new Date(),
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      previousValue: input.previousValue,
      newValue: input.newValue,
      success: input.success ?? true,
      errorMessage: input.errorMessage,
    };

    if (input.session) {
      await AuditLog.create([doc], { session: input.session });
    } else {
      await AuditLog.create(doc);
    }
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}
