import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { adminResetEmployeePassword } from "@/services/user.service";

const resetSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "users",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const { newPassword } = resetSchema.parse(body);

    const result = await adminResetEmployeePassword(id, newPassword, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(result, 200, "Employee password reset successfully");
  } catch (error) {
    return handleRouteError(error);
  }
}
