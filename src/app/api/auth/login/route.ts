import { NextRequest, NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import argon2 from "argon2";
import dbConnect, {
  friendlyDatabaseErrorMessage,
  isDatabaseConnectionError,
} from "@/lib/db/mongodb";
import "@/models";
import User from "@/models/User";
import RateLimiter from "@/lib/auth/rate-limiter";
import { sessionCookieName, useSecureCookies } from "@/lib/auth/auth.config";
import { recordAuditLog } from "@/services/audit.service";
import { getClientIp } from "@/lib/security";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(
      body.username || body.email || body.identifier || "",
    )
      .trim()
      .toLowerCase();
    const password = String(body.password || "");
    const rememberMe = Boolean(body.rememberMe);

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, error: "Username and password are required" },
        { status: 400 },
      );
    }

    const ip = getClientIp(req);
    const rateLimit = RateLimiter.check(
      `${ip}:${identifier}`,
      "login",
      10,
      15 * 60 * 1000,
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many login attempts. Please try again later.",
        },
        { status: 429 },
      );
    }

    await dbConnect();

    const user = await User.findOne({
      $or: [{ username: identifier }, { email: identifier }],
    })
      .select("+password")
      .populate("role", "name");

    if (!user || !user.password) {
      RateLimiter.recordFailure(`${ip}:${identifier}`, "login");
      await recordAuditLog({
        action: "LOGIN_FAILED",
        module: "auth",
        ipAddress: ip,
        userAgent: req.headers.get("user-agent") || undefined,
        success: false,
        errorMessage: `Unknown user: ${identifier}`,
      });
      return NextResponse.json(
        { success: false, error: "Invalid credentials" },
        { status: 401 },
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        {
          success: false,
          error: "Account is deactivated. Please contact administrator.",
        },
        { status: 403 },
      );
    }

    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      return NextResponse.json(
        {
          success: false,
          error: "Account is locked due to multiple failed login attempts.",
        },
        { status: 403 },
      );
    }

    const isValid = await argon2.verify(user.password, password);
    if (!isValid) {
      const nextAttempts = (user.loginAttempts || 0) + 1;
      const update: Record<string, unknown> = {
        $inc: { loginAttempts: 1 },
      };
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        update.$set = {
          lockoutUntil: new Date(Date.now() + LOCKOUT_DURATION_MS),
        };
      }
      await User.findByIdAndUpdate(user._id, update);
      RateLimiter.recordFailure(`${ip}:${identifier}`, "login");
      await recordAuditLog({
        userId: user._id.toString(),
        userRole: (user.role as unknown as { name?: string })?.name,
        action: "LOGIN_FAILED",
        module: "auth",
        ipAddress: ip,
        userAgent: req.headers.get("user-agent") || undefined,
        success: false,
        errorMessage: `Invalid password (attempt ${nextAttempts})`,
      });
      return NextResponse.json(
        { success: false, error: "Invalid credentials" },
        { status: 401 },
      );
    }

    await User.findByIdAndUpdate(user._id, {
      $set: { loginAttempts: 0, lastLoginAt: new Date() },
      $unset: { lockoutUntil: 1 },
    });
    RateLimiter.reset(`${ip}:${identifier}`, "login");

    const roleDoc = user.role as unknown as { _id: unknown; name: string };
    const maxAge = rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret) {
      return NextResponse.json(
        { success: false, error: "Server authentication secret not configured" },
        { status: 500 },
      );
    }

    const sessionExp = Math.floor(Date.now() / 1000) + maxAge;
    const jwtToken = await encode({
      secret,
      maxAge,
      token: {
        sub: user._id.toString(),
        id: user._id.toString(),
        email: user.email,
        name: `${user.firstName} ${user.lastName}`,
        role: roleDoc.name,
        roleId: String(roleDoc._id),
        employeeId: user.employeeId,
        username: user.username,
        department: user.department?.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        isActive: user.isActive,
        mustChangePassword: Boolean(user.mustChangePassword),
        sessionExp,
      },
    });

    await recordAuditLog({
      userId: user._id.toString(),
      userRole: roleDoc.name,
      action: "LOGIN_SUCCESS",
      module: "auth",
      recordId: user._id.toString(),
      recordModel: "User",
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") || undefined,
      success: true,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        employeeId: user.employeeId,
        username: user.username,
        email: user.email,
        role: roleDoc.name,
        department: user.department?.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        mustChangePassword: Boolean(user.mustChangePassword),
      },
    });

    response.cookies.set(sessionCookieName, jwtToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: useSecureCookies,
      path: "/",
      maxAge,
    });

    return response;
  } catch (error: unknown) {
    if (isDatabaseConnectionError(error)) {
      return NextResponse.json(
        { success: false, error: friendlyDatabaseErrorMessage(error) },
        { status: 503 },
      );
    }
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
