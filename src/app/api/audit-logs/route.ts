import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import AuditLog from "@/models/AuditLog";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "audit_logs",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") || 25)));
    const mod = sp.get("module") || "";
    const action = sp.get("action") || "";

    const query: Record<string, unknown> = {};
    if (mod) query.module = mod;
    if (action) query.action = { $regex: action.trim(), $options: "i" };

    const [logs, total] = await Promise.all([
      AuditLog.find(query)
        .populate("userId", "firstName lastName employeeId email")
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(query),
    ]);

    return apiSuccess(logs, 200, "Success", {
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
