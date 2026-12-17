"use client";

import React, { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/common/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils";
import {
  dispatchNotificationsUpdated,
  getNotificationHref,
} from "@/lib/notifications";
import type { PortalRole } from "@/components/layout/sidebar";
import { CheckCheck, Check, ArrowRight } from "lucide-react";

interface NotificationRow {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, unknown>;
}

export function NotificationsView() {
  const pathname = usePathname();
  const router = useRouter();
  const role: PortalRole = pathname.startsWith("/md")
    ? "super_admin"
    : pathname.startsWith("/admin")
      ? "admin"
      : "employee";

  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=50");
      const json = await res.json();
      if (res.ok) {
        setItems(json.data || []);
        setUnreadCount(json.unreadCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const markRead = async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, { method: "PATCH" });
    dispatchNotificationsUpdated();
    void load();
  };

  const openNotification = async (item: NotificationRow) => {
    if (!item.isRead) {
      await fetch(`/api/notifications/${item._id}/read`, { method: "PATCH" });
      dispatchNotificationsUpdated();
    }
    const targetHref = getNotificationHref(role, item);
    if (targetHref !== pathname) {
      router.push(targetHref);
    } else {
      void load();
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    dispatchNotificationsUpdated();
    void load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={`${unreadCount} unread notifications`}
        actions={
          unreadCount > 0 ? (
            <Button variant="outline" size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4 mr-2" /> Mark All as Read
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              title="No notifications"
              description="You are all caught up. Alerts for requests, stock, expiry, and warranties appear here."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n._id} className={n.isRead ? "opacity-75" : "border-primary/40 bg-blue-50/30"}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{n.title}</span>
                    {!n.isRead && <Badge>New</Badge>}
                    <Badge variant="outline" className="text-[10px]">
                      {n.type.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="text-sm text-slate-700">{n.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(n.createdAt, "dd MMM yyyy HH:mm")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void openNotification(n)}
                  >
                    Open <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                  {!n.isRead && (
                    <Button size="sm" variant="ghost" onClick={() => void markRead(n._id)}>
                      <Check className="h-4 w-4 mr-1" /> Read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
