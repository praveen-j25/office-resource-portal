import Ably from "ably";
import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import Notification, { type NotificationType } from "@/models/Notification";
import User from "@/models/User";
import Role from "@/models/Role";

let ablyRest: Ably.Rest | null = null;
let warnedMissingKey = false;

function hasValidAblyKey(): boolean {
  const key = process.env.ABLY_KEY;
  if (!key || key === "your-ably-api-key" || !key.includes(":")) {
    return false;
  }
  return true;
}

export function getAblyRestClient(): Ably.Rest | null {
  if (!hasValidAblyKey()) {
    if (!warnedMissingKey) {
      warnedMissingKey = true;
      console.warn("ABLY_KEY not configured - real-time Ably push skipped");
    }
    return null;
  }
  if (!ablyRest) {
    ablyRest = new Ably.Rest({ key: process.env.ABLY_KEY! });
  }
  return ablyRest;
}

export async function publishRealtimeEvent(
  channelName: string,
  eventName: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  const client = getAblyRestClient();
  if (!client) return false;
  try {
    const channel = client.channels.get(channelName);
    await channel.publish(eventName, data);
    return true;
  } catch (error) {
    console.error("Failed to publish Ably event:", error);
    return false;
  }
}

export interface SendNotificationParams {
  recipient: string | mongoose.Types.ObjectId;
  recipientRole: "super_admin" | "admin" | "employee";
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  dedupKey?: string;
}

export async function sendNotification(params: SendNotificationParams) {
  await dbConnect();

  const recipientId =
    typeof params.recipient === "string"
      ? new mongoose.Types.ObjectId(params.recipient)
      : params.recipient;

  try {
    if (params.dedupKey) {
      const existing = await Notification.findOne({
        recipient: recipientId,
        dedupKey: params.dedupKey,
      }).lean();
      if (existing) {
        return existing;
      }
    }

    const notification = await Notification.create({
      recipient: recipientId,
      recipientRole: params.recipientRole,
      type: params.type,
      title: params.title,
      message: params.message,
      data: params.data,
      dedupKey: params.dedupKey,
      channel: "realtime",
    });

    await publishRealtimeEvent(`user:${recipientId.toString()}`, "notification", {
      id: notification._id.toString(),
      type: params.type,
      title: params.title,
      message: params.message,
      data: params.data,
      createdAt: notification.createdAt,
    });

    return notification;
  } catch (err: unknown) {
    // Ignore duplicate key errors on dedupKey
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: number }).code === 11000
    ) {
      return null;
    }
    console.error("Error creating notification:", err);
    return null;
  }
}

/**
 * Notify all active users of a given role (e.g., all 3 MDs or all 5 Admins)
 * and push an organization-wide dashboard refresh event on the role channel.
 */
export async function notifyRoleUsers(
  roleName: "super_admin" | "admin",
  params: Omit<SendNotificationParams, "recipient" | "recipientRole"> & {
    dashboardEvent?: string;
    dashboardPayload?: Record<string, unknown>;
  },
) {
  await dbConnect();
  const roleDoc = await Role.findOne({ name: roleName }).lean();
  if (!roleDoc) return;

  const users = await User.find({ role: roleDoc._id, isActive: true })
    .select("_id")
    .lean();

  await Promise.all(
    users.map((u) =>
      sendNotification({
        recipient: u._id,
        recipientRole: roleName,
        type: params.type,
        title: params.title,
        message: params.message,
        data: params.data,
        dedupKey: params.dedupKey,
      }),
    ),
  );

  const channelName = roleName === "super_admin" ? "md:updates" : "admin:updates";
  await publishRealtimeEvent(
    channelName,
    params.dashboardEvent || params.type,
    {
      title: params.title,
      message: params.message,
      ...(params.dashboardPayload || {}),
      timestamp: new Date().toISOString(),
    },
  );
}
