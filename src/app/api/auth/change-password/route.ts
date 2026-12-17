import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import argon2 from "argon2";
import { authOptions } from "@/lib/auth/auth.config";
import dbConnect from "@/lib/db/mongodb";
import "@/models";
import User from "@/models/User";
import {
  apiError,
  apiSuccess,
  getClientIp,
  handleRouteError,
  validatePasswordStrength,
} from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return apiError("Authentication required", 401);
    }

    const body = await req.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    if (currentPassword === newPassword) {
      return apiError("New password must be different from your current password", 400);
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return apiError(strength.errors.join(". "), 400);
    }

    await dbConnect();
    const user = await User.findById(session.user.id)
      .select("+password")
      .populate("role", "name");

    if (!user || !user.isActive || !user.password) {
      return apiError("Account not found or deactivated", 403);
    }

    const matches = await argon2.verify(user.password, currentPassword);
    if (!matches) {
      return apiError("Current password is incorrect", 400);
    }

    const hashedPassword = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    await User.findByIdAndUpdate(user._id, {
      $set: {
        password: hashedPassword,
        mustChangePassword: false,
        loginAttempts: 0,
      },
      $unset: { lockoutUntil: 1 },
    });

    const roleName = (user.role as unknown as { name?: string })?.name || session.user.role;
    await recordAuditLog({
      userId: user._id.toString(),
      userRole: roleName,
      action: "PASSWORD_CHANGED",
      module: "auth",
      recordId: user._id.toString(),
      recordModel: "User",
      ipAddress: getClientIp(req),
      success: true,
    });

    return apiSuccess({ mustChangePassword: false }, 200, "Password updated successfully");
  } catch (error) {
    return handleRouteError(error);
  }
}
