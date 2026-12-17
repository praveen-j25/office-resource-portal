import { NextRequest } from "next/server";
import { z } from "zod";
import argon2 from "argon2";
import dbConnect from "@/lib/db/mongodb";
import User from "@/models/User";
import { authorizeApi } from "@/lib/permissions/rbac";
import {
  apiError,
  apiSuccess,
  handleRouteError,
  validatePasswordStrength,
  getClientIp,
} from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

const updateProfileSchema = z.object({
  phone: z.string().trim().max(20).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "profile",
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const user = await User.findById(auth.user!.id)
      .populate("role", "name description")
      .populate("department", "name code")
      .lean();

    if (!user) return apiError("User not found", 404);
    return apiSuccess(user);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "profile",
      allowedRoles: ["admin", "employee"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = updateProfileSchema.parse(body);

    await dbConnect();
    const user = await User.findById(auth.user!.id).select("+password");
    if (!user) return apiError("User not found", 404);

    if (validated.phone !== undefined) {
      user.phone = validated.phone || undefined;
    }

    if (validated.newPassword) {
      if (!validated.currentPassword) {
        return apiError("Current password is required to set a new password", 400);
      }
      const matches = await argon2.verify(user.password, validated.currentPassword);
      if (!matches) {
        return apiError("Current password is incorrect", 400);
      }
      const strength = validatePasswordStrength(validated.newPassword);
      if (!strength.valid) {
        return apiError(strength.errors.join(". "), 400);
      }
      user.password = await argon2.hash(validated.newPassword, {
        type: argon2.argon2id,
      });
      user.mustChangePassword = false;
    }

    await user.save();

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "PROFILE_UPDATED",
      module: "profile",
      recordId: user._id.toString(),
      recordModel: "User",
      ipAddress: getClientIp(req),
      newValue: {
        phoneUpdated: validated.phone !== undefined,
        passwordChanged: Boolean(validated.newPassword),
      },
    });

    return apiSuccess(user.toJSON(), 200, "Profile updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
