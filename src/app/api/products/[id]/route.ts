import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import { Product, Inventory } from "@/models";
import { authorizeApi } from "@/lib/permissions/rbac";
import { productSchema } from "@/lib/validations/schemas";
import { apiError, apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import { updateProduct } from "@/services/catalogue.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "products",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    await dbConnect();
    const product = await Product.findById(id)
      .populate("category", "name code")
      .lean();
    if (!product) return apiError("Product not found", 404);

    const inv = await Inventory.findOne({ product: product._id }).lean();
    return apiSuccess({
      ...product,
      availableStock: inv?.availableStock ?? 0,
      reservedStock: inv?.reservedStock ?? 0,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "products",
      allowedRoles: ["admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const body = await req.json();
    const validated = productSchema.partial().parse(body);

    const updated = await updateProduct(id, validated, {
      id: auth.user!.id,
      role: auth.user!.role,
      ipAddress: getClientIp(req),
    });

    return apiSuccess(updated, 200, "Product updated");
  } catch (error) {
    return handleRouteError(error);
  }
}
