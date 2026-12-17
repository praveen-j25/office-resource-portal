"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  Bell,
  User as UserIcon,
  ChevronDown,
  LogOut,
  ChevronRight,
  KeyRound,
  CheckCheck,
  ExternalLink,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import {
  NOTIFICATIONS_UPDATED_EVENT,
  getNotificationHref,
} from "@/lib/notifications";
import type { PortalRole } from "./sidebar";

interface NavbarNotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, unknown>;
}

interface NavbarProps {
  role: PortalRole;
  roleLabel: string;
  user: {
    id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    employeeId?: string;
  };
  onOpenMobileMenu: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export default function Navbar({
  role,
  roleLabel,
  user,
  onOpenMobileMenu,
  onOpenChangePassword,
  onLogout,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState<NavbarNotificationItem[]>([]);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);

  const notifHref =
    role === "super_admin"
      ? "/md/notifications"
      : role === "admin"
        ? "/admin/notifications"
        : "/employee/notifications";

  const profileHref =
    role === "employee"
      ? "/employee/profile"
      : role === "admin"
        ? "/admin/settings"
        : "/md/dashboard";

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=8");
      if (!res.ok) return;
      const json = await res.json();
      if (typeof json.unreadCount === "number") {
        setUnreadCount(json.unreadCount);
      }
      if (Array.isArray(json.data)) {
        setRecentNotifs(json.data);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const init = setTimeout(() => {
      void fetchNotifications();
    }, 0);
    const timer = setInterval(() => {
      void fetchNotifications();
    }, 30000);
    const onSync = () => {
      void fetchNotifications();
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onSync);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onSync);
    };
  }, [pathname, fetchNotifications]);

  const handleNotificationClick = async (item: NavbarNotificationItem) => {
    if (!item.isRead) {
      setRecentNotifs((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch(`/api/notifications/${item._id}/read`, { method: "PATCH" }).catch(
        () => {},
      );
    }
    setNotifMenuOpen(false);
    router.push(getNotificationHref(role, item));
  };

  const handleMarkAllRead = async () => {
    setRecentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  const segments = pathname
    .split("/")
    .filter(Boolean)
    .map((s) =>
      s
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" "),
    );

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-4 border-b border-border bg-card px-4 sm:px-6 no-print">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onOpenMobileMenu}
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      <div className="flex-1 flex items-center justify-between gap-4 min-w-0">
        <nav
          aria-label="Breadcrumb"
          className="hidden sm:flex items-center gap-1.5 text-sm text-muted-foreground truncate"
        >
          {segments.map((seg, idx) => (
            <React.Fragment key={`${seg}-${idx}`}>
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              <span
                className={
                  idx === segments.length - 1
                    ? "font-semibold text-foreground truncate"
                    : "truncate"
                }
              >
                {seg}
              </span>
            </React.Fragment>
          ))}
        </nav>

        <div className="flex items-center gap-3 ml-auto">
          {role === "super_admin" && (
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Read-Only Access
            </Badge>
          )}

          <DropdownMenu
            open={notifMenuOpen}
            onOpenChange={(open) => {
              setNotifMenuOpen(open);
              if (open) void fetchNotifications();
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 p-0">
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
                <div className="text-sm font-semibold text-slate-900">
                  Notifications{" "}
                  {unreadCount > 0 && (
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">
                      {unreadCount} new
                    </Badge>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center text-xs font-medium text-primary hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5 mr-1" /> Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-border">
                {recentNotifs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    No notifications yet.
                  </div>
                ) : (
                  recentNotifs.map((n) => (
                    <button
                      key={n._id}
                      type="button"
                      onClick={() => void handleNotificationClick(n)}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                        n.isRead ? "opacity-75" : "bg-blue-50/40"
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                          n.isRead ? "bg-slate-300" : "bg-primary"
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {n.title}
                          </span>
                          <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0" />
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                          {n.message}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {formatDate(n.createdAt, "dd MMM yyyy HH:mm")}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
              <div className="border-t border-border p-2 bg-slate-50/70">
                <Button variant="ghost" size="sm" className="w-full text-xs text-primary" asChild>
                  <Link href={notifHref} onClick={() => setNotifMenuOpen(false)}>
                    View All Notifications
                  </Link>
                </Button>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-2"
              >
                <UserIcon className="h-4 w-4 text-primary" />
                <span className="hidden sm:inline font-medium">
                  {user.firstName || "User"} {user.lastName || ""}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-3 py-2">
                <div className="text-sm font-semibold">
                  {user.firstName} {user.lastName}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {user.email}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Badge variant="secondary" className="text-[11px]">
                    {roleLabel}
                  </Badge>
                  {user.employeeId && (
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {user.employeeId}
                    </span>
                  )}
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={profileHref} className="cursor-pointer">
                  {role === "employee"
                    ? "My Profile"
                    : role === "admin"
                      ? "Portal Settings"
                      : "Dashboard Overview"}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={notifHref} className="cursor-pointer">
                  Notifications
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onOpenChangePassword}
                className="cursor-pointer"
              >
                <KeyRound className="h-4 w-4 mr-2 text-primary" />
                Change Password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onLogout}
                className="text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
