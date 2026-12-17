import mongoose, { Schema, Document, Model } from "mongoose";

export interface IRole extends Document {
  name: "super_admin" | "admin" | "employee";
  description: string;
  isSystem: boolean;
  permissions: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      enum: ["super_admin", "admin", "employee"],
      required: true,
      unique: true,
    },
    description: { type: String, required: true },
    isSystem: { type: Boolean, default: true },
    permissions: [{ type: Schema.Types.ObjectId, ref: "Permission" }],
  },
  { timestamps: true },
);

export const Role: Model<IRole> =
  mongoose.models.Role || mongoose.model<IRole>("Role", RoleSchema);

export default Role;
