"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useRealtimeChannel } from "@/hooks/use-realtime";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dispatchNotificationsUpdated } from "@/lib/notifications";
import {
  Users,
  Package,
  Boxes,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  IndianRupee,
  ShieldAlert,
  CalendarClock,
  ClipboardList,
  Truck,
  FileText,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

interface PendingRequestItem {
  _id: string;
  requestId: string;
  employee?: { firstName: string; lastName: string; employeeId: string };
  product?: { name: string; unitOfMeasurement?: string };
  quantity: number;
  status: string;
  createdAt: string;
}

interface AdminDashboardPayload {
  kpis: {
    totalEmployees: number;
    totalProducts: number;
    availableStock: number;
    lowStock: number;
    pendingRequests: number;
    approvedRequests: number;
    purchaseOrders: number;
    monthlyExpensesPaise: number;
    warrantyAlerts: number;
    expiryAlerts: number;
  };
  pendingList: PendingRequestItem[];
  lowStockItems?: {
    productId: string;
    name: string;
    productCode: string;
    availableStock: number;
    minimumStockLevel: number;
    unitOfMeasurement: string;
  }[];
  monthlyExpenditure?: { label: string; amountRupees: number; orders: number }[];
}

export function AdminDashboardClient() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<PendingRequestItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/admin", { cache: "no-store" });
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

  useRealtimeChannel("admin:updates", (_eventName, payload) => {
    const info = payload as { title?: string; message?: string } | undefined;
    if (info?.title) {
      toast({ title: info.title, description: info.message });
    }
    void load();
  });

  const handleQuickApprove = async (item: PendingRequestItem) => {
    setProcessingId(item._id);
    try {
      const res = await fetch(`/api/requests/${item._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "approved", internalRemarks: "Confirmed via Admin Dashboard" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Approval failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: `Ticket ${item.requestId} confirmed`, variant: "success" });
        dispatchNotificationsUpdated();
        void load();
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleQuickReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setProcessingId(rejectTarget._id);
    try {
      const res = await fetch(`/api/requests/${rejectTarget._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "rejected", rejectionReason }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Rejection failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: `Ticket ${rejectTarget.requestId} rejected`, variant: "success" });
        setRejectTarget(null);
        setRejectionReason("");
        dispatchNotificationsUpdated();
        void load();
      }
    } finally {
      setProcessingId(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Operational Dashboard" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, pendingList, lowStockItems = [], monthlyExpenditure = [] } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Operational Dashboard"
        description="Manage employee accounts, confirm tickets, record bills/GST/warranty/part numbers, and update office stock"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Link href="/admin/employees" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Employees" value={kpis.totalEmployees} icon={Users} />
        </Link>
        <Link href="/admin/products" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Total Products" value={kpis.totalProducts} icon={Package} />
        </Link>
        <Link href="/admin/inventory" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Available Stock" value={kpis.availableStock} icon={Boxes} tone="success" />
        </Link>
        <Link href="/admin/inventory" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Low Stock" value={kpis.lowStock} icon={AlertTriangle} tone={kpis.lowStock > 0 ? "critical" : "default"} />
        </Link>
        <Link href="/admin/requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Pending Tickets" value={kpis.pendingRequests} icon={Clock} tone="warning" />
        </Link>
        <Link href="/admin/requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Approved Tickets" value={kpis.approvedRequests} icon={CheckCircle2} tone="success" />
        </Link>
        <Link href="/admin/purchases" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Purchase Orders" value={kpis.purchaseOrders} icon={ShoppingCart} />
        </Link>
        <Link href="/admin/reports" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Monthly Expenses" value={formatCurrency(kpis.monthlyExpensesPaise, true)} icon={IndianRupee} />
        </Link>
        <Link href="/admin/warranty" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Warranty Alerts" value={kpis.warrantyAlerts} icon={ShieldAlert} tone={kpis.warrantyAlerts > 0 ? "warning" : "default"} />
        </Link>
        <Link href="/admin/expiry" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Expiry Alerts" value={kpis.expiryAlerts} icon={CalendarClock} tone={kpis.expiryAlerts > 0 ? "warning" : "default"} />
        </Link>
      </div>

      {/* Interactive Ticket Approvals + Spend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Monthly Purchase Spend (Last 6 Months)</CardTitle>
              <CardDescription>Live expenditure from recorded purchase bills</CardDescription>
            </div>
            <Link href="/admin/purchases">
              <Button size="sm">Record Purchase</Button>
            </Link>
          </CardHeader>
          <CardContent className="h-64">
            {monthlyExpenditure.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No purchase bills recorded yet. Click &quot;Record Purchase&quot; to add one.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyExpenditure}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
                  <Bar dataKey="amountRupees" name="Bill Total (₹)" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Tickets Awaiting Confirmation</CardTitle>
              <CardDescription>Approve or reject employee requests inline</CardDescription>
            </div>
            <Link href="/admin/requests" className="text-xs text-primary hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="space-y-3 max-h-72 overflow-y-auto">
            {pendingList.length === 0 ? (
              <p className="text-xs text-muted-foreground">All caught up — no pending tickets.</p>
            ) : (
              pendingList.map((r) => (
                <div
                  key={r._id}
                  className="flex items-center justify-between border-b pb-2.5 last:border-0 gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {r.product?.name} (×{r.quantity})
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {r.requestId} · {r.employee?.firstName} {r.employee?.lastName} ·{" "}
                      {formatDate(r.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Confirm / Approve Ticket"
                      disabled={processingId === r._id}
                      onClick={() => void handleQuickApprove(r)}
                    >
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Reject Ticket"
                      disabled={processingId === r._id}
                      onClick={() => setRejectTarget(r)}
                    >
                      <XCircle className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Quick Operational Actions</CardTitle>
            <CardDescription>Jump directly to daily office resource tasks</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <QuickAction icon={Users} label="Manage Employees" href="/admin/employees" />
            <QuickAction icon={ClipboardList} label="Confirm Tickets" href="/admin/requests" />
            <QuickAction icon={ShoppingCart} label="Update Purchase &amp; Bill" href="/admin/purchases" />
            <QuickAction icon={Truck} label="Receive / Issue Stock" href="/admin/inventory" />
            <QuickAction icon={FileText} label="Upload Invoice" href="/admin/invoices" />
            <QuickAction icon={FileText} label="Excel / PDF Reports" href="/admin/reports" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Low Stock Watchlist</CardTitle>
              <CardDescription>Products at or below minimum stock</CardDescription>
            </div>
            <Link href="/admin/inventory" className="text-xs text-primary hover:underline">
              Restock
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {lowStockItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">All office stock levels are healthy.</p>
            ) : (
              lowStockItems.map((item) => (
                <div key={item.productId} className="flex items-center justify-between border-b pb-2 last:border-0 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{item.name}</div>
                    <div className="text-muted-foreground">{item.productCode}</div>
                  </div>
                  <Badge variant="destructive">
                    {item.availableStock} / {item.minimumStockLevel} {item.unitOfMeasurement}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Reject Ticket Modal */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Ticket {rejectTarget?.requestId}</DialogTitle>
            <DialogDescription>
              {rejectTarget?.employee?.firstName} {rejectTarget?.employee?.lastName} —{" "}
              {rejectTarget?.product?.name} (×{rejectTarget?.quantity})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickReject} className="space-y-4">
            <Textarea
              placeholder="Provide reason for rejection..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={Boolean(processingId)}>
                Reject Ticket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-2 p-4 rounded-lg border border-border bg-slate-50/60 hover:bg-slate-100 transition-colors text-center"
    >
      <Icon className="h-5 w-5 text-primary" />
      <span className="text-xs font-semibold text-slate-800">{label}</span>
    </Link>
  );
}
