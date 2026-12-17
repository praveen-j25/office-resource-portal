import { NextRequest } from "next/server";
import dbConnect from "@/lib/db/mongodb";
import Notification from "@/models/Notification";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiError, apiSuccess, handleRouteError } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "notifications",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    await dbConnect();

    const updated = await Notification.findOneAndUpdate(
      { _id: id, recipient: auth.user!.id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true },
    ).lean();

    if (!updated) return apiError("Notification not found", 404);
    return apiSuccess(updated, 200, "Notification marked as read");
  } catch (error) {
    return handleRouteError(error);
  }
}
