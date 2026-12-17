"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Plus, Search, Edit, Eye } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface VendorRow {
  _id: string;
  vendorId: string;
  companyName: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  gstin?: string;
  isActive: boolean;
  totalPurchases?: number;
  totalSpentPaise?: number;
}

export default function AdminVendorsPage() {
  const { toast } = useToast();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<VendorRow | null>(null);
  const [detail, setDetail] = useState<{
    vendor: VendorRow;
    purchases: { _id: string; purchaseId: string; product?: { name: string }; grandTotal: number; purchaseDate: string; status: string }[];
    invoices: { _id: string; invoiceId: string; invoiceNumber: string; amount: number; fileUrl: string }[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    companyName: "",
    contactPerson: "",
    email: "",
    phone: "",
    address: "",
    gstin: "",
    isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await fetch(`/api/vendors${qs}`);
      const json = await res.json();
      if (res.ok) setVendors(json.data || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editing ? `/api/vendors/${editing._id}` : "/api/vendors";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      } else {
        toast({ title: editing ? "Vendor updated" : "Vendor created", variant: "success" });
        setOpen(false);
        setEditing(null);
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const viewDetail = async (id: string) => {
    const res = await fetch(`/api/vendors/${id}`);
    const json = await res.json();
    if (res.ok) setDetail(json.data);
  };

  const columns: LegacyColumnDef<VendorRow, unknown>[] = [
    { accessorKey: "vendorId", header: "Vendor ID" },
    {
      accessorKey: "companyName",
      header: "Company Name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.companyName}</div>
          <div className="text-xs text-muted-foreground">{row.original.contactPerson || "—"}</div>
        </div>
      ),
    },
    {
      accessorKey: "gstin",
      header: "GSTIN",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.gstin || "Unregistered"}</span>
      ),
    },
    {
      id: "contact",
      header: "Contact",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>{row.original.phone || "—"}</div>
          <div className="text-muted-foreground">{row.original.email || ""}</div>
        </div>
      ),
    },
    {
      id: "spent",
      header: "Expenditure",
      cell: ({ row }) => (
        <div>
          <div className="font-semibold">
            {formatCurrency(row.original.totalSpentPaise || 0, true)}
          </div>
          <div className="text-xs text-muted-foreground">
            {row.original.totalPurchases || 0} orders
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? "active" : "inactive"} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => viewDetail(row.original._id)}>
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setEditing(row.original);
              setForm({
                companyName: row.original.companyName,
                contactPerson: row.original.contactPerson || "",
                email: row.original.email || "",
                phone: row.original.phone || "",
                address: row.original.address || "",
                gstin: row.original.gstin || "",
                isActive: row.original.isActive,
              });
              setOpen(true);
            }}
          >
            <Edit className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor Management"
        description="Manage suppliers, GSTIN details, and vendor-wise purchase history"
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setForm({
                companyName: "",
                contactPerson: "",
                email: "",
                phone: "",
                address: "",
                gstin: "",
                isActive: true,
              });
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-2" /> Add Vendor
          </Button>
        }
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search vendors by name, ID or GSTIN..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <DataTable columns={columns} data={vendors} loading={loading} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Vendor" : "Add Vendor"}</DialogTitle>
            <DialogDescription>
              Indian GSTIN format is validated structurally (15 characters).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label>Company Name *</Label>
              <Input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Contact Person</Label>
                <Input
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>GSTIN</Label>
                <Input
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder="29ABCDE1234F1Z5"
                  maxLength={15}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Address</Label>
              <Textarea
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Save Vendor"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail?.vendor.companyName}</DialogTitle>
            <DialogDescription>
              {detail?.vendor.vendorId} · GSTIN: {detail?.vendor.gstin || "N/A"}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold mb-2">
                  Purchase History ({detail.purchases.length})
                </h4>
                {detail.purchases.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No purchases recorded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.purchases.map((p) => (
                      <div key={p._id} className="flex justify-between text-xs border rounded p-2">
                        <span>
                          <strong>{p.purchaseId}</strong> — {p.product?.name} · {formatDate(p.purchaseDate)}
                        </span>
                        <span className="font-semibold">{formatCurrency(p.grandTotal, true)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="text-sm font-semibold mb-2">
                  Invoices ({detail.invoices.length})
                </h4>
                {detail.invoices.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No invoices uploaded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.invoices.map((inv) => (
                      <div key={inv._id} className="flex justify-between items-center text-xs border rounded p-2">
                        <span>
                          <strong>{inv.invoiceNumber}</strong> ({inv.invoiceId}) — {formatCurrency(inv.amount, true)}
                        </span>
                        <a
                          href={inv.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary underline"
                        >
                          View File
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
