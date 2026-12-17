import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import dbConnect from "@/lib/db/mongodb";
import User from "@/models/User";
import RateLimiter from "@/lib/auth/rate-limiter";
import { recordAuditLog } from "@/services/audit.service";
import { getClientIp } from "@/lib/security";

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!normalizedEmail) {
      return NextResponse.json(
        { success: false, error: "Email is required" },
        { status: 400 },
      );
    }

    const ip = getClientIp(req);
    const rl = RateLimiter.check(`${ip}:${normalizedEmail}`, "forgot-password", 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many reset requests. Please try again later." },
        { status: 429 },
      );
    }

    await dbConnect();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !user.isActive) {
      return NextResponse.json({
        success: true,
        message: "If an active account exists, a password reset token has been generated.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000);

    await User.findByIdAndUpdate(user._id, {
      passwordResetToken: tokenHash,
      passwordResetExpires: resetExpires,
    });

    await recordAuditLog({
      userId: user._id.toString(),
      action: "PASSWORD_RESET_REQUESTED",
      module: "auth",
      recordId: user._id.toString(),
      recordModel: "User",
      ipAddress: ip,
      success: true,
    });

    return NextResponse.json({
      success: true,
      message: "If an active account exists, a password reset link has been sent.",
      ...(process.env.NODE_ENV === "development" && { resetToken: rawToken }),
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
