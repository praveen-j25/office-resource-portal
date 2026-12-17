import { NextRequest } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/db/mongodb";
import Notification from "@/models/Notification";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError } from "@/lib/security";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "read",
      resource: "notifications",
    });
    if (auth.errorResponse) return auth.errorResponse;

    await dbConnect();
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") || 20)));
    const unread = sp.get("unread");

    const query: Record<string, unknown> = { recipient: auth.user!.id };
    if (unread === "true") query.isRead = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(query),
      Notification.countDocuments({ recipient: auth.user!.id, isRead: false }),
    ]);

    return apiSuccess(notifications, 200, "Success", {
      unreadCount,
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

const markSchema = z.object({
  notificationId: z.string().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authorizeApi(req, {
      action: "update",
      resource: "notifications",
    });
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const { notificationId, markAll } = markSchema.parse(body);

    await dbConnect();
    if (markAll) {
      await Notification.updateMany(
        { recipient: auth.user!.id, isRead: false },
        { $set: { isRead: true, readAt: new Date() } },
      );
    } else if (notificationId) {
      await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: auth.user!.id },
        { $set: { isRead: true, readAt: new Date() } },
      );
    }

    return apiSuccess({ updated: true }, 200, "Notifications marked as read");
  } catch (error) {
    return handleRouteError(error);
  }
}
