import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import Department from "@/models/Department";
import { authorizeApi } from "@/lib/permissions/rbac";
import { departmentSchema } from "@/lib/validations/schemas";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "departments",
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const departments = await Department.find().sort({ name: 1 }).lean();
    return apiSuccess(departments);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "departments",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = departmentSchema.parse(body);

    await dbConnect();
    const dept = await Department.create({
      ...validated,
      code: validated.code.toUpperCase(),
    });

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "DEPARTMENT_CREATED",
      module: "departments",
      recordId: dept._id.toString(),
      recordModel: "Department",
      ipAddress: getClientIp(req),
      newValue: { name: dept.name, code: dept.code },
    });

    return apiSuccess(dept, 201, "Department created");
  } catch (error) {
    return handleRouteError(error);
  }
}
