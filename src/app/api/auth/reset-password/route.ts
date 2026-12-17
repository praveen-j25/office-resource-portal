import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import argon2 from "argon2";
import dbConnect from "@/lib/db/mongodb";
import User from "@/models/User";
import { validatePasswordStrength, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function POST(req: NextRequest) {
  try {
    const { token, password } = await req.json();

    if (!token || !password) {
      return NextResponse.json(
        { success: false, error: "Token and password are required" },
        { status: 400 },
      );
    }

    const strength = validatePasswordStrength(String(password));
    if (!strength.valid) {
      return NextResponse.json(
        { success: false, error: strength.errors.join(". ") },
        { status: 400 },
      );
    }

    await dbConnect();

    const tokenHash = crypto
      .createHash("sha256")
      .update(String(token))
      .digest("hex");

    const user = await User.findOne({
      passwordResetToken: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired reset token" },
        { status: 400 },
      );
    }

    const hashedPassword = await argon2.hash(String(password), {
      type: argon2.argon2id,
    });

    await User.findByIdAndUpdate(user._id, {
      $set: {
        password: hashedPassword,
        loginAttempts: 0,
        mustChangePassword: false,
      },
      $unset: {
        passwordResetToken: 1,
        passwordResetExpires: 1,
        lockoutUntil: 1,
      },
    });

    await recordAuditLog({
      userId: user._id.toString(),
      action: "PASSWORD_RESET_COMPLETED",
      module: "auth",
      recordId: user._id.toString(),
      recordModel: "User",
      ipAddress: getClientIp(req),
      success: true,
    });

    return NextResponse.json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
