"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeChannel } from "@/hooks/use-realtime";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Users,
  UserCog,
  Package,
  Boxes,
  Laptop,
  Clock,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  IndianRupee,
  AlertTriangle,
  CalendarClock,
  ShieldAlert,
  Store,
  Activity,
  RefreshCw,
  ArrowRight,
  FileSpreadsheet,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface MDDashboardPayload {
  kpis: {
    totalEmployees: number;
    totalAdmins: number;
    totalProducts: number;
    totalAvailableStock: number;
    totalAssignedAssets: number;
    pendingRequests: number;
    approvedRequests: number;
    rejectedRequests: number;
    totalPurchases: number;
    totalMoneySpentPaise: number;
    lowStockProducts: number;
    expiringProducts: number;
    warrantyExpiring: number;
    totalVendors: number;
  };
  purchaseAnalytics: {
    monthlyExpenditure: { label: string; amountRupees: number; orders: number }[];
    totalPaidPaise: number;
    totalOutstandingPaise: number;
    productWiseSpending: { name: string; amountRupees: number }[];
    departmentWiseSpending: { name: string; amountRupees: number }[];
    vendorWiseSpending: { name: string; amountRupees: number }[];
  };
  inventoryOverview: {
    availableStock: number;
    issuedStock: number;
    lowStock: number;
    damagedStock: number;
    expiredStock: number;
  };
  requestOverview: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    completed: number;
  };
  warrantyOverview: {
    active: number;
    expiringSoon: number;
    expired: number;
    underRepair: number;
  };
  recentActivities: {
    _id: string;
    action: string;
    module: string;
    timestamp: string;
    userId?: { firstName: string; lastName: string; employeeId: string };
    newValue?: Record<string, unknown>;
  }[];
}

const CHART_COLORS = ["#1e3a8a", "#2563eb", "#0284c7", "#15803d", "#d97706", "#64748b"];

export function MDDashboardClient() {
  const { toast } = useToast();
  const [data, setData] = useState<MDDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activityFilter, setActivityFilter] = useState<string>("all");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/md", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setData(json.data);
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

  useRealtimeChannel("md:updates", (_eventName, payload) => {
    const info = payload as { title?: string; message?: string } | undefined;
    if (info?.title) {
      toast({ title: info.title, description: info.message });
    }
    void load();
  });

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Managing Director Dashboard" readOnlyBadge />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const {
    kpis,
    purchaseAnalytics,
    inventoryOverview,
    requestOverview,
    warrantyOverview,
    recentActivities,
  } = data;

  const filteredActivities =
    activityFilter === "all"
      ? recentActivities
      : recentActivities.filter((a) => a.module === activityFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Managing Director Dashboard"
        description="Organization-wide real-time visibility across employee tickets, office purchases, stock, assets, and all user activities"
        readOnlyBadge
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-emerald-700 border-emerald-200 bg-emerald-50">
              Live Sync Enabled
            </Badge>
            <Button variant="outline" size="sm" asChild>
              <Link href="/md/reports">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" /> Reports &amp; Exports
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        }
      />

      {/* 14 Interactive Click-Through KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <Link href="/md/employees" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Employees" value={kpis.totalEmployees} icon={Users} />
        </Link>
        <Link href="/md/employees" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Admins" value={kpis.totalAdmins} icon={UserCog} />
        </Link>
        <Link href="/md/products" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Products" value={kpis.totalProducts} icon={Package} />
        </Link>
        <Link href="/md/inventory" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Available Stock" value={kpis.totalAvailableStock} icon={Boxes} tone="success" />
        </Link>
        <Link href="/md/assets" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Assigned Assets" value={kpis.totalAssignedAssets} icon={Laptop} />
        </Link>
        <Link href="/md/requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Pending Tickets" value={kpis.pendingRequests} icon={Clock} tone="warning" />
        </Link>
        <Link href="/md/requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Approved Tickets" value={kpis.approvedRequests} icon={CheckCircle2} tone="success" />
        </Link>
        <Link href="/md/requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Rejected Tickets" value={kpis.rejectedRequests} icon={XCircle} tone="critical" />
        </Link>
        <Link href="/md/purchases" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Purchases" value={kpis.totalPurchases} icon={ShoppingCart} />
        </Link>
        <Link href="/md/reports" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Total Spent"
            value={formatCurrency(kpis.totalMoneySpentPaise, true)}
            icon={IndianRupee}
          />
        </Link>
        <Link href="/md/inventory" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Low Stock"
            value={kpis.lowStockProducts}
            icon={AlertTriangle}
            tone={kpis.lowStockProducts > 0 ? "critical" : "default"}
          />
        </Link>
        <Link href="/md/inventory" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Expiring Stock"
            value={kpis.expiringProducts}
            icon={CalendarClock}
            tone={kpis.expiringProducts > 0 ? "warning" : "default"}
          />
        </Link>
        <Link href="/md/assets" className="block transition-transform hover:-translate-y-0.5">
          <StatCard
            title="Warranty Alerts"
            value={kpis.warrantyExpiring}
            icon={ShieldAlert}
            tone={kpis.warrantyExpiring > 0 ? "warning" : "default"}
          />
        </Link>
        <Link href="/md/purchases" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Vendors" value={kpis.totalVendors} icon={Store} />
        </Link>
      </div>

      {/* Purchase Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Monthly Purchase Expenditure (₹)</CardTitle>
              <CardDescription>
                Paid: {formatCurrency(purchaseAnalytics.totalPaidPaise, true)} · Outstanding:{" "}
                {formatCurrency(purchaseAnalytics.totalOutstandingPaise, true)}
              </CardDescription>
            </div>
            <Link href="/md/reports">
              <Button size="sm" variant="outline">
                Download Reports <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="h-72">
            {purchaseAnalytics.monthlyExpenditure.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No recorded purchases yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={purchaseAnalytics.monthlyExpenditure}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
                  <Bar dataKey="amountRupees" name="Expenditure (₹)" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vendor-wise Spending</CardTitle>
            <CardDescription>Top suppliers by purchase volume</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {purchaseAnalytics.vendorWiseSpending.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No vendor spend recorded
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={purchaseAnalytics.vendorWiseSpending}
                    dataKey="amountRupees"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name }) => String(name).slice(0, 14)}
                  >
                    {purchaseAnalytics.vendorWiseSpending.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Product & Department Spend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Product-wise Spending</CardTitle>
            <CardDescription>Top office products by expenditure</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {purchaseAnalytics.productWiseSpending.length === 0 ? (
              <p className="text-muted-foreground text-xs">No product spend recorded.</p>
            ) : (
              purchaseAnalytics.productWiseSpending.map((item) => (
                <div key={item.name} className="flex justify-between border-b pb-1.5 last:border-0">
                  <span>{item.name}</span>
                  <span className="font-semibold">₹{item.amountRupees.toLocaleString("en-IN")}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Department-wise Spending</CardTitle>
            <CardDescription>Expenditure allocated by internal office department</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {purchaseAnalytics.departmentWiseSpending.length === 0 ? (
              <p className="text-muted-foreground text-xs">No department-allocated spend recorded.</p>
            ) : (
              purchaseAnalytics.departmentWiseSpending.map((item) => (
                <div key={item.name} className="flex justify-between border-b pb-1.5 last:border-0">
                  <span>{item.name}</span>
                  <span className="font-semibold">₹{item.amountRupees.toLocaleString("en-IN")}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overviews & Interactive Activity Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Inventory Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Available Stock</span><strong>{inventoryOverview.availableStock}</strong></div>
            <div className="flex justify-between"><span>Issued Stock</span><strong>{inventoryOverview.issuedStock}</strong></div>
            <div className="flex justify-between"><span>Low Stock Items</span><strong className="text-destructive">{inventoryOverview.lowStock}</strong></div>
            <div className="flex justify-between"><span>Damaged Stock</span><strong>{inventoryOverview.damagedStock}</strong></div>
            <div className="flex justify-between"><span>Expired Batches</span><strong className="text-warning">{inventoryOverview.expiredStock}</strong></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ticket &amp; Request Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Total Tickets</span><strong>{requestOverview.total}</strong></div>
            <div className="flex justify-between"><span>Pending Review</span><strong className="text-warning">{requestOverview.pending}</strong></div>
            <div className="flex justify-between"><span>Approved</span><strong className="text-success">{requestOverview.approved}</strong></div>
            <div className="flex justify-between"><span>Rejected</span><strong className="text-destructive">{requestOverview.rejected}</strong></div>
            <div className="flex justify-between"><span>Issued / Completed</span><strong>{requestOverview.completed}</strong></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Warranty Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Active Warranties</span><strong className="text-success">{warrantyOverview.active}</strong></div>
            <div className="flex justify-between"><span>Expiring Soon</span><strong className="text-warning">{warrantyOverview.expiringSoon}</strong></div>
            <div className="flex justify-between"><span>Expired</span><strong className="text-destructive">{warrantyOverview.expired}</strong></div>
            <div className="flex justify-between"><span>Under Repair</span><strong>{warrantyOverview.underRepair}</strong></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" /> All User Activity
              </CardTitle>
              <Link href="/md/audit-logs" className="text-xs text-primary hover:underline">
                Full Log
              </Link>
            </div>
            <div className="flex flex-wrap gap-1 pt-2">
              {[
                { key: "all", label: "All" },
                { key: "requests", label: "Tickets" },
                { key: "purchases", label: "Purchases" },
                { key: "inventory", label: "Stock" },
                { key: "assets", label: "Assets" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActivityFilter(tab.key)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    activityFilter === tab.key
                      ? "bg-primary text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-64 overflow-y-auto pt-2">
            {filteredActivities.length === 0 ? (
              <p className="text-xs text-muted-foreground">No activities in this category yet.</p>
            ) : (
              filteredActivities.map((act) => (
                <div key={act._id} className="border-b pb-2 last:border-0 text-xs">
                  <div className="font-semibold text-slate-900">
                    {act.action.replace(/_/g, " ")}
                  </div>
                  <div className="text-muted-foreground">
                    {act.userId
                      ? `${act.userId.firstName} ${act.userId.lastName} (${act.userId.employeeId})`
                      : "System"}{" "}
                    · {formatDate(act.timestamp, "dd MMM HH:mm")}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
