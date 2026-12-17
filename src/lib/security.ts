import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import mongoose from "mongoose";
import {
  friendlyDatabaseErrorMessage,
  isDatabaseConnectionError,
} from "@/lib/db/mongodb";

export function withSecurityHeaders(
  handler: (req: NextRequest) => Promise<NextResponse> | NextResponse,
) {
  return async function (req: NextRequest) {
    const response = await handler(req);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("X-XSS-Protection", "1; mode=block");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    if (process.env.NODE_ENV === "production") {
      response.headers.set(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }
    return response;
  };
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Password must be at least 8 characters long");
  }
  if (password.length > 128) {
    errors.push("Password must be less than 128 characters");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain at least one uppercase letter");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain at least one lowercase letter");
  }
  if (!/[0-9]/.test(password)) {
    errors.push("Password must contain at least one number");
  }
  if (!/[!@#$%^&*(),.?":{}|<>_\-+=]/.test(password)) {
    errors.push("Password must contain at least one special character");
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Server-safe plain-text sanitization: strips control characters and trims.
 */
export function sanitizeInput(input: string): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, (ch) => (ch === "<" ? "&lt;" : "&gt;"))
    .trim();
}

export function escapeHtml(unsafe: string): string {
  if (typeof unsafe !== "string") return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function apiSuccess<T>(
  data: T,
  status = 200,
  message = "Success",
  extra?: Record<string, unknown>,
) {
  return NextResponse.json(
    {
      success: true,
      message,
      data,
      ...extra,
      timestamp: new Date().toISOString(),
    },
    { status },
  );
}

export function apiError(
  error: string | unknown,
  status = 400,
  details?: unknown,
) {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : "An unexpected error occurred";
  return NextResponse.json(
    {
      success: false,
      error: message,
      ...(details !== undefined ? { details } : {}),
      timestamp: new Date().toISOString(),
    },
    { status },
  );
}

export function handleRouteError(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "issues" in error &&
    Array.isArray((error as { issues: unknown[] }).issues)
  ) {
    const issues = (error as { issues: { path: (string | number)[]; message: string }[] }).issues;
    const summary = issues
      .map((i) => `${i.path.join(".") || "field"}: ${i.message}`)
      .join("; ");
    return apiError(summary || "Validation failed", 400, issues);
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: number }).code === 11000
  ) {
    return apiError("Duplicate record already exists", 409);
  }
  if (isDatabaseConnectionError(error)) {
    return apiError(friendlyDatabaseErrorMessage(error), 503);
  }
  const errObj = error as { status?: number; message?: string };
  const status = typeof errObj?.status === "number" ? errObj.status : 500;
  return apiError(errObj?.message || "Internal server error", status);
}

export function getClientIp(req?: NextRequest | Request): string {
  if (!req) return "unknown";
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export function toObjectId(id?: string): mongoose.Types.ObjectId | undefined {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) return undefined;
  return new mongoose.Types.ObjectId(id);
}

export function createAuditLogEntry({
  userId,
  userRole,
  action,
  module,
  recordId,
  recordModel,
  ipAddress,
  userAgent,
  success = true,
  errorMessage,
  previousValue,
  newValue,
}: {
  userId?: string;
  userRole?: string;
  action: string;
  module: string;
  recordId?: string;
  recordModel?: string;
  ipAddress?: string;
  userAgent?: string;
  success?: boolean;
  errorMessage?: string;
  previousValue?: unknown;
  newValue?: unknown;
}) {
  return {
    userId: toObjectId(userId),
    userRole,
    action,
    module,
    recordId: toObjectId(recordId),
    recordModel,
    timestamp: new Date(),
    ipAddress,
    userAgent,
    previousValue,
    newValue,
    success,
    errorMessage,
  };
}
