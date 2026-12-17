import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import Category from "@/models/Category";
import { authorizeApi } from "@/lib/permissions/rbac";
import { categorySchema } from "@/lib/validations/schemas";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { recordAuditLog } from "@/services/audit.service";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "categories",
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const categories = await Category.find().sort({ name: 1 }).lean();
    return apiSuccess(categories);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "create",
      resource: "categories",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const validated = categorySchema.parse(body);

    await dbConnect();
    const category = await Category.create({
      ...validated,
      code: validated.code.toUpperCase(),
    });

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "CATEGORY_CREATED",
      module: "categories",
      recordId: category._id.toString(),
      recordModel: "Category",
      ipAddress: getClientIp(req),
      newValue: { name: category.name, code: category.code },
    });

    return apiSuccess(category, 201, "Category created");
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "categories",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const { id, ...rest } = body;
    if (!id) return apiError("Category id is required", 400);

    const validated = categorySchema.partial().parse(rest);
    await dbConnect();

    const updated = await Category.findByIdAndUpdate(
      id,
      {
        ...validated,
        ...(validated.code ? { code: validated.code.toUpperCase() } : {}),
      },
      { new: true },
    ).lean();

    if (!updated) return apiError("Category not found", 404);

    await recordAuditLog({
      userId: auth.user!.id,
      userRole: auth.user!.role,
      action: "CATEGORY_UPDATED",
      module: "categories",
      recordId: String(id),
      recordModel: "Category",
      ipAddress: getClientIp(req),
      newValue: validated as Record<string, unknown>,
    });

    return apiSuccess(updated, 200, "Category updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
