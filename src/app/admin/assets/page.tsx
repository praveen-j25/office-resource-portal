"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Plus, Search, UserCheck, RotateCcw, Wrench } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface AssetRow {
  _id: string;
  assetId: string;
  serialNumber: string;
  brand?: string;
  model?: string;
  product?: { _id: string; name: string; productCode: string };
  assignedEmployee?: { _id: string; firstName: string; lastName: string; employeeId: string };
  department?: { name: string };
  purchaseCost?: number;
  warrantyEndDate?: string;
  warrantyStatus: string;
  condition: string;
  status: string;
}

export default function AdminAssetsPage() {
  const { toast } = useToast();
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [products, setProducts] = useState<{ _id: string; name: string; productCode: string }[]>([]);
  const [employees, setEmployees] = useState<{ _id: string; firstName: string; lastName: string; employeeId: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<{
    asset: AssetRow;
    action: "assign" | "return" | "repair" | "complete_repair";
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    product: "",
    serialNumber: "",
    brand: "",
    model: "",
    purchaseDate: new Date().toISOString().slice(0, 10),
    purchaseCostRupees: 0,
    invoiceReference: "",
    warrantyStartDate: new Date().toISOString().slice(0, 10),
    warrantyEndDate: "",
    assignedEmployee: "",
    condition: "new" as "new" | "good" | "fair" | "poor" | "damaged",
    location: "Head Office",
  });

  const [actionForm, setActionForm] = useState({
    assignedEmployee: "",
    condition: "good",
    repairIssue: "",
    repairResolution: "",
    repairCostRupees: 0,
    remarks: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        ...(search ? { search } : {}),
      });
      const res = await fetch(`/api/assets?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setAssets(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    Promise.all([
      fetch("/api/products?trackingType=fixed_asset&limit=100").then((r) => r.json()),
      fetch("/api/users?role=employee&limit=100").then((r) => r.json()),
    ])
      .then(([p, u]) => {
        setProducts(p.data || []);
        setEmployees(u.data || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Asset registered", variant: "success" });
        setCreateOpen(false);
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/assets/${actionTarget.asset._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: actionTarget.action,
          ...actionForm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Asset updated", variant: "success" });
        setActionTarget(null);
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const columns: LegacyColumnDef<AssetRow, unknown>[] = [
    {
      accessorKey: "assetId",
      header: "Asset ID / SN",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.assetId}</div>
          <div className="text-xs font-mono text-muted-foreground">
            SN: {row.original.serialNumber}
          </div>
        </div>
      ),
    },
    {
      id: "product",
      header: "Asset",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs text-muted-foreground">
            {[row.original.brand, row.original.model].filter(Boolean).join(" ") || "—"}
          </div>
        </div>
      ),
    },
    {
      id: "assigned",
      header: "Assigned To",
      cell: ({ row }) =>
        row.original.assignedEmployee ? (
          <div>
            <div className="font-medium">
              {row.original.assignedEmployee.firstName} {row.original.assignedEmployee.lastName}
            </div>
            <div className="text-xs text-muted-foreground">
              {row.original.assignedEmployee.employeeId}
            </div>
          </div>
        ) : (
          <span className="text-muted-foreground text-xs">Unassigned</span>
        ),
    },
    {
      id: "cost",
      header: "Cost",
      cell: ({ row }) =>
        row.original.purchaseCost ? formatCurrency(row.original.purchaseCost, true) : "—",
    },
    {
      id: "warranty",
      header: "Warranty",
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <StatusBadge status={row.original.warrantyStatus} />
          <div className="text-xs text-muted-foreground">
            {formatDate(row.original.warrantyEndDate)}
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            title="Assign / Reassign"
            onClick={() => {
              setActionForm({ ...actionForm, assignedEmployee: "" });
              setActionTarget({ asset: row.original, action: "assign" });
            }}
          >
            <UserCheck className="h-4 w-4 text-primary" />
          </Button>
          {row.original.status === "assigned" && (
            <Button
              size="icon"
              variant="ghost"
              title="Return Asset"
              onClick={() => setActionTarget({ asset: row.original, action: "return" })}
            >
              <RotateCcw className="h-4 w-4 text-warning" />
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            title={row.original.status === "under_repair" ? "Complete Repair" : "Send for Repair"}
            onClick={() =>
              setActionTarget({
                asset: row.original,
                action: row.original.status === "under_repair" ? "complete_repair" : "repair",
              })
            }
          >
            <Wrench className="h-4 w-4 text-slate-600" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="IT Asset Management"
        description="Track serialized fixed assets, employee assignments, conditions, and warranty lifecycles"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> Register Asset
          </Button>
        }
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by Asset ID, Serial Number, Brand..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
        />
      </div>

      <DataTable
        columns={columns}
        data={assets}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      {/* Register Asset */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Register Serialized Asset</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Product *</Label>
                <select
                  value={form.product}
                  onChange={(e) => setForm({ ...form, product: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select asset product</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.productCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Serial Number *</Label>
                <Input
                  value={form.serialNumber}
                  onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Brand</Label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Model</Label>
                <Input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Purchase Cost (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.purchaseCostRupees}
                  onChange={(e) =>
                    setForm({ ...form, purchaseCostRupees: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Invoice Reference</Label>
                <Input
                  value={form.invoiceReference}
                  onChange={(e) => setForm({ ...form, invoiceReference: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Warranty Start</Label>
                <Input
                  type="date"
                  value={form.warrantyStartDate}
                  onChange={(e) => setForm({ ...form, warrantyStartDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Warranty End</Label>
                <Input
                  type="date"
                  value={form.warrantyEndDate}
                  onChange={(e) => setForm({ ...form, warrantyEndDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Assign Employee (Optional)</Label>
              <select
                value={form.assignedEmployee}
                onChange={(e) => setForm({ ...form, assignedEmployee: e.target.value })}
                className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
              >
                <option value="">Keep Available in Store</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeId})
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Register Asset"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Asset Lifecycle Action */}
      <Dialog open={Boolean(actionTarget)} onOpenChange={(o) => !o && setActionTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              {actionTarget?.action.replace("_", " ")} — {actionTarget?.asset.assetId}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAction} className="space-y-3">
            {actionTarget?.action === "assign" && (
              <div className="space-y-1">
                <Label>Assign to Employee *</Label>
                <select
                  value={actionForm.assignedEmployee}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, assignedEmployee: e.target.value })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select employee</option>
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeId})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {actionTarget?.action === "repair" && (
              <>
                <div className="space-y-1">
                  <Label>Reported Issue *</Label>
                  <Input
                    value={actionForm.repairIssue}
                    onChange={(e) => setActionForm({ ...actionForm, repairIssue: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Estimated Repair Cost (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={actionForm.repairCostRupees}
                    onChange={(e) =>
                      setActionForm({ ...actionForm, repairCostRupees: Number(e.target.value) })
                    }
                  />
                </div>
              </>
            )}
            {actionTarget?.action === "complete_repair" && (
              <div className="space-y-1">
                <Label>Resolution Notes *</Label>
                <Input
                  value={actionForm.repairResolution}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, repairResolution: e.target.value })
                  }
                  required
                />
              </div>
            )}
            <div className="space-y-1">
              <Label>Remarks</Label>
              <Input
                value={actionForm.remarks}
                onChange={(e) => setActionForm({ ...actionForm, remarks: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActionTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Updating..." : "Confirm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
