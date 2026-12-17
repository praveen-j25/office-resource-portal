import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPermission extends Document {
  action:
    | "create"
    | "read"
    | "update"
    | "delete"
    | "approve"
    | "purchase"
    | "issue"
    | "download";
  resource: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const PermissionSchema = new Schema<IPermission>(
  {
    action: { type: String, required: true },
    resource: { type: String, required: true },
    description: { type: String, required: true },
  },
  { timestamps: true },
);

PermissionSchema.index({ action: 1, resource: 1 }, { unique: true });

export const Permission: Model<IPermission> =
  mongoose.models.Permission ||
  mongoose.model<IPermission>("Permission", PermissionSchema);

export default Permission;
