"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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
import { formatDate } from "@/lib/utils";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  PackageCheck,
  Laptop,
  PlusCircle,
  Search,
  Send,
} from "lucide-react";

interface ProductOption {
  _id: string;
  name: string;
  productCode: string;
  partNumber?: string;
  category?: { name: string };
  unitOfMeasurement: string;
  availableStock: number;
}

interface EmployeeDashboardPayload {
  stats: {
    totalRequests: number;
    pending: number;
    approved: number;
    rejected: number;
    completed: number;
    assignedAssets: number;
  };
  availableProducts: ProductOption[];
  recentRequests: {
    _id: string;
    requestId: string;
    product?: { name: string; unitOfMeasurement: string };
    quantity: number;
    status: string;
    createdAt: string;
  }[];
}

export function EmployeeDashboardClient({ userId }: { userId: string }) {
  const { toast } = useToast();
  const [data, setData] = useState<EmployeeDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [quickTarget, setQuickTarget] = useState<ProductOption | null>(null);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/employee", { cache: "no-store" });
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

  useRealtimeChannel(`user:${userId}`, (_eventName, payload) => {
    const info = payload as { title?: string; message?: string } | undefined;
    if (info?.title) {
      toast({ title: info.title, description: info.message });
    }
    void load();
  });

  const handleQuickRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: quickTarget._id,
          quantity: Number(qty),
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Request failed", description: json.error, variant: "destructive" });
      } else {
        toast({
          title: `Ticket ${json.data?.requestId || ""} submitted`,
          description: "Admins have been notified to confirm your request.",
          variant: "success",
        });
        setQuickTarget(null);
        setQty(1);
        setReason("");
        void load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Employee Dashboard" />
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const { stats, availableProducts, recentRequests } = data;
  const filteredProducts = search.trim()
    ? availableProducts.filter(
        (p) =>
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.productCode.toLowerCase().includes(search.toLowerCase()),
      )
    : availableProducts;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Dashboard"
        description="Request monitors, accessories, printers &amp; office supplies and track ticket confirmation"
        actions={
          <Link href="/employee/new-request">
            <Button>
              <PlusCircle className="h-4 w-4 mr-2" /> Request Product
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <Link href="/employee/my-requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="My Tickets" value={stats.totalRequests} icon={FileText} />
        </Link>
        <Link href="/employee/my-requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Pending" value={stats.pending} icon={Clock} tone="warning" />
        </Link>
        <Link href="/employee/my-requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Approved" value={stats.approved} icon={CheckCircle2} tone="success" />
        </Link>
        <Link href="/employee/my-requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Rejected" value={stats.rejected} icon={XCircle} tone="critical" />
        </Link>
        <Link href="/employee/my-requests" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Issued / Done" value={stats.completed} icon={PackageCheck} tone="success" />
        </Link>
        <Link href="/employee/my-assets" className="block transition-transform hover:-translate-y-0.5">
          <StatCard title="Assigned Assets" value={stats.assignedAssets} icon={Laptop} />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Office Products &amp; Accessories</CardTitle>
              <CardDescription>Search and submit a product request in one click</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-48">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search items..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Link href="/employee/products">
                <Button size="sm" variant="outline">Full Catalogue</Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {filteredProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No matching products found.</p>
            ) : (
              filteredProducts.map((p) => (
                <div
                  key={p._id}
                  className="flex justify-between items-center border-b pb-2 last:border-0 text-sm"
                >
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {p.category?.name || "—"} · {p.productCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        p.availableStock > 0
                          ? "text-success font-semibold text-xs"
                          : "text-warning font-semibold text-xs"
                      }
                    >
                      {p.availableStock} {p.unitOfMeasurement}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setQuickTarget(p);
                        setQty(1);
                        setReason("");
                      }}
                    >
                      Request
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Recent Tickets</CardTitle>
              <CardDescription>Live confirmation status</CardDescription>
            </div>
            <Link href="/employee/my-requests">
              <Button size="sm" variant="ghost">All</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentRequests.length === 0 ? (
              <p className="text-xs text-muted-foreground">You have not raised any product tickets yet.</p>
            ) : (
              recentRequests.map((r) => (
                <div
                  key={r._id}
                  className="flex justify-between items-center border-b pb-2 last:border-0 text-sm"
                >
                  <div>
                    <div className="font-medium">
                      {r.product?.name} (×{r.quantity})
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.requestId} · {formatDate(r.createdAt)}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Request Modal */}
      <Dialog open={Boolean(quickTarget)} onOpenChange={(o) => !o && setQuickTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request {quickTarget?.name}</DialogTitle>
            <DialogDescription>
              Code: {quickTarget?.productCode} · Available stock: {quickTarget?.availableStock}{" "}
              {quickTarget?.unitOfMeasurement}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickRequest} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Quantity *</Label>
              <Input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reason / Office Requirement *</Label>
              <Textarea
                placeholder="Explain why you need this product..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setQuickTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <Send className="h-4 w-4 mr-2" />
                {submitting ? "Submitting..." : "Submit Ticket"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
