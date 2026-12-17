import type { PortalRole } from "@/components/layout/sidebar";

export const NOTIFICATIONS_UPDATED_EVENT = "portal:notifications-updated";

export function dispatchNotificationsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export interface NotificationLinkTarget {
  type: string;
  data?: Record<string, unknown>;
}

export function getNotificationHref(
  role: PortalRole,
  notification: NotificationLinkTarget,
): string {
  const t = String(notification.type || "").toLowerCase();
  const requestId = notification.data?.requestId
    ? String(notification.data.requestId)
    : "";

  if (role === "super_admin") {
    if (t.startsWith("request_")) return "/md/requests";
    if (t.includes("low_stock") || t.includes("expir") || t === "product_expired") {
      return "/md/inventory";
    }
    if (t.includes("warranty")) return "/md/assets";
    if (t.includes("purchase")) return "/md/purchases";
    if (t.includes("employee")) return "/md/employees";
    return "/md/notifications";
  }

  if (role === "admin") {
    if (t.startsWith("request_")) {
      return requestId
        ? `/admin/requests?request=${encodeURIComponent(requestId)}`
        : "/admin/requests";
    }
    if (t.includes("low_stock")) return "/admin/inventory";
    if (t.includes("expiry") || t === "product_expired") return "/admin/expiry";
    if (t.includes("warranty")) return "/admin/warranty";
    if (t.includes("purchase")) return "/admin/purchases";
    return "/admin/notifications";
  }

  if (t.startsWith("request_")) return "/employee/my-requests";
  if (t.includes("asset")) return "/employee/my-assets";
  return "/employee/notifications";
}
