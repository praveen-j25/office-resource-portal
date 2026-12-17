"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Users,
  Package,
  FolderTree,
  ClipboardList,
  CheckSquare,
  ShoppingCart,
  Store,
  FileSpreadsheet,
  Boxes,
  ArrowLeftRight,
  CalendarClock,
  Laptop,
  ShieldCheck,
  BarChart3,
  Bell,
  History,
  Settings,
  PlusCircle,
  UserCircle,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Building2,
  X,
  type LucideIcon,
} from "lucide-react";

export type PortalRole = "super_admin" | "admin" | "employee";

interface NavItemDef {
  label: string;
  href: string;
  icon: LucideIcon;
}

const NAV_ITEMS: Record<PortalRole, NavItemDef[]> = {
  super_admin: [
    { label: "Dashboard", href: "/md/dashboard", icon: LayoutDashboard },
    { label: "Employees", href: "/md/employees", icon: Users },
    { label: "Products", href: "/md/products", icon: Package },
    { label: "Requests", href: "/md/requests", icon: ClipboardList },
    { label: "Purchases", href: "/md/purchases", icon: ShoppingCart },
    { label: "Inventory", href: "/md/inventory", icon: Boxes },
    { label: "Assets & Warranty", href: "/md/assets", icon: Laptop },
    { label: "Reports", href: "/md/reports", icon: BarChart3 },
    { label: "Audit Logs", href: "/md/audit-logs", icon: History },
    { label: "Notifications", href: "/md/notifications", icon: Bell },
  ],
  admin: [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Employees", href: "/admin/employees", icon: Users },
    { label: "Product Catalogue", href: "/admin/products", icon: Package },
    { label: "Categories", href: "/admin/categories", icon: FolderTree },
    { label: "Employee Requests", href: "/admin/requests", icon: ClipboardList },
    { label: "Approvals", href: "/admin/approvals", icon: CheckSquare },
    { label: "Purchases", href: "/admin/purchases", icon: ShoppingCart },
    { label: "Vendors", href: "/admin/vendors", icon: Store },
    { label: "Invoices", href: "/admin/invoices", icon: FileSpreadsheet },
    { label: "Inventory", href: "/admin/inventory", icon: Boxes },
    { label: "Stock Movements", href: "/admin/stock-movements", icon: ArrowLeftRight },
    { label: "Expiry Tracking", href: "/admin/expiry", icon: CalendarClock },
    { label: "Assets", href: "/admin/assets", icon: Laptop },
    { label: "Warranty", href: "/admin/warranty", icon: ShieldCheck },
    { label: "Reports & Analytics", href: "/admin/reports", icon: BarChart3 },
    { label: "Notifications", href: "/admin/notifications", icon: Bell },
    { label: "Activity Logs", href: "/admin/activity-logs", icon: History },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ],
  employee: [
    { label: "Dashboard", href: "/employee/dashboard", icon: LayoutDashboard },
    { label: "Product Catalogue", href: "/employee/products", icon: Package },
    { label: "New Request", href: "/employee/new-request", icon: PlusCircle },
    { label: "My Requests", href: "/employee/my-requests", icon: ClipboardList },
    { label: "My Assigned Assets", href: "/employee/my-assets", icon: Laptop },
    { label: "Notifications", href: "/employee/notifications", icon: Bell },
    { label: "My Profile", href: "/employee/profile", icon: UserCircle },
  ],
};

interface SidebarProps {
  role: PortalRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

export default function Sidebar({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
}: SidebarProps) {
  const pathname = usePathname();
  const items = NAV_ITEMS[role];

  const renderLinks = (isMobile: boolean) => (
    <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={isMobile ? onCloseMobile : undefined}
            title={collapsed && !isMobile ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              collapsed && !isMobile && "justify-center px-2",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && (
              <span className="truncate">{item.label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-border bg-card transition-all duration-200 shrink-0 no-print",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <div className="flex items-center justify-between h-14 px-3 border-b border-border shrink-0">
          {!collapsed && (
            <div className="flex items-center gap-2 font-bold text-primary truncate">
              <Building2 className="h-5 w-5 shrink-0" />
              <span className="truncate text-base">OfficePortal</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn("h-8 w-8", collapsed && "mx-auto")}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        </div>

        {renderLinks(false)}

        <div className="p-2 border-t border-border">
          <Button
            onClick={onLogout}
            variant="ghost"
            className={cn(
              "w-full text-sm text-destructive hover:bg-red-50 hover:text-destructive flex items-center gap-2",
              collapsed ? "justify-center px-2" : "justify-start",
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex flex-col w-64 max-w-[80vw] bg-card border-r border-border shadow-xl">
            <div className="flex items-center justify-between h-14 px-4 border-b border-border">
              <div className="flex items-center gap-2 font-bold text-primary">
                <Building2 className="h-5 w-5" />
                <span>OfficePortal</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={onCloseMobile}
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {renderLinks(true)}

            <div className="p-3 border-t border-border">
              <Button
                onClick={onLogout}
                variant="destructive"
                className="w-full text-sm flex items-center justify-center gap-2"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </Button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
