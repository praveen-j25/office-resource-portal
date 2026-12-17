"use client";

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { Plus, Search, Edit, PackageCheck } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface PurchaseRow {
  _id: string;
  purchaseId: string;
  request?: { _id: string; requestId: string };
  vendor?: { _id: string; companyName: string; gstin?: string };
  vendorGstin?: string;
  product?: {
    _id: string;
    name: string;
    productCode: string;
    partNumber?: string;
    trackingType?: string;
  };
  partNumber?: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number;
  discount: number;
  taxableAmount: number;
  gstType: "cgst_sgst" | "igst";
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  otherCharges: number;
  grandTotal: number;
  paidAmount: number;
  paymentStatus: "pending" | "paid" | "partially_paid" | "failed";
  status: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  warrantyMonths?: number;
  warrantyStartDate?: string;
  warrantyEndDate?: string;
  warrantyNotes?: string;
  purchaseDate: string;
}

function AdminPurchasesContent() {
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedRequestId = searchParams.get("request") || "";

  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [vendors, setVendors] = useState<{ _id: string; companyName: string; gstin?: string }[]>([]);
  const [products, setProducts] = useState<
    { _id: string; name: string; productCode: string; partNumber?: string; trackingType?: string }[]
  >([]);
  const [approvedRequests, setApprovedRequests] = useState<
    {
      _id: string;
      requestId: string;
      product?: { _id: string; name: string; partNumber?: string };
      quantity: number;
      department?: { _id: string };
    }[]
  >([]);
  const [departments, setDepartments] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [open, setOpen] = useState(Boolean(preselectedRequestId));
  const [editTarget, setEditTarget] = useState<PurchaseRow | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseRow | null>(null);
  const [receiveQty, setReceiveQty] = useState(1);
  const [receiveRemarks, setReceiveRemarks] = useState("");
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    request: preselectedRequestId,
    purchaseJustification: "",
    department: "",
    vendor: "",
    vendorGstin: "",
    product: "",
    partNumber: "",
    quantity: 1,
    unitPriceRupees: 0,
    discountRupees: 0,
    gstType: "cgst_sgst" as "cgst_sgst" | "igst",
    gstRate: 18,
    otherChargesRupees: 0,
    paymentStatus: "pending" as "pending" | "paid" | "partially_paid" | "failed",
    paidAmountRupees: 0,
    paymentMethod: "",
    paymentReference: "",
    invoiceNumber: "",
    invoiceDate: new Date().toISOString().slice(0, 10),
    purchaseDate: new Date().toISOString().slice(0, 10),
    warrantyMonths: 12,
    warrantyStartDate: new Date().toISOString().slice(0, 10),
    warrantyEndDate: "",
    warrantyNotes: "",
    serialNumbersRaw: "",
    status: "ordered" as "draft" | "ordered" | "partially_received" | "received",
    remarks: "",
  });

  const [editForm, setEditForm] = useState({
    unitPriceRupees: 0,
    discountRupees: 0,
    gstType: "cgst_sgst" as "cgst_sgst" | "igst",
    gstRate: 18,
    otherChargesRupees: 0,
    vendorGstin: "",
    partNumber: "",
    invoiceNumber: "",
    invoiceDate: "",
    warrantyMonths: 12,
    warrantyStartDate: "",
    warrantyEndDate: "",
    warrantyNotes: "",
    paymentStatus: "paid" as PurchaseRow["paymentStatus"],
    paidAmountRupees: 0,
    paymentMethod: "",
    paymentReference: "",
    status: "ordered",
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
      const res = await fetch(`/api/purchases?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setPurchases(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    Promise.all([
      fetch("/api/vendors").then((r) => r.json()),
      fetch("/api/products?limit=100").then((r) => r.json()),
      fetch("/api/requests?status=approved&limit=100").then((r) => r.json()),
      fetch("/api/departments").then((r) => r.json()),
    ])
      .then(([v, p, reqs, depts]) => {
        setVendors(v.data || []);
        setProducts(p.data || []);
        const reqList = reqs.data || [];
        setApprovedRequests(reqList);
        setDepartments(depts.data || []);
        if (preselectedRequestId) {
          const matched = reqList.find(
            (r: { _id: string }) => r._id === preselectedRequestId,
          );
          if (matched) {
            setForm((prev) => ({
              ...prev,
              request: matched._id,
              product: matched.product?._id || "",
              partNumber: matched.product?.partNumber || "",
              quantity: matched.quantity || 1,
              department: matched.department?._id || "",
            }));
          }
        }
      })
      .catch(() => {});
  }, [preselectedRequestId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const previewTotals = useMemo(() => {
    const unitPaise = Math.round((Number(form.unitPriceRupees) || 0) * 100);
    const gross = unitPaise * (Number(form.quantity) || 0);
    const discount = Math.min(Math.round((Number(form.discountRupees) || 0) * 100), gross);
    const taxable = gross - discount;
    const totalGst = Math.round((taxable * (Number(form.gstRate) || 0)) / 100);
    const cgst = form.gstType === "cgst_sgst" ? Math.floor(totalGst / 2) : 0;
    const sgst = form.gstType === "cgst_sgst" ? totalGst - cgst : 0;
    const igst = form.gstType === "igst" ? totalGst : 0;
    const other = Math.round((Number(form.otherChargesRupees) || 0) * 100);
    return {
      taxable,
      cgst,
      sgst,
      igst,
      grandTotal: taxable + cgst + sgst + igst + other,
    };
  }, [form]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const serialNumbers = form.serialNumbersRaw
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          serialNumbers: serialNumbers.length > 0 ? serialNumbers : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Purchase failed", description: json.error, variant: "destructive" });
        return;
      }

      const createdPurchase = json.data?.purchase;
      if (invoiceFile && createdPurchase?._id) {
        const fd = new FormData();
        fd.append("purchase", createdPurchase._id);
        fd.append("vendor", form.vendor);
        fd.append("invoiceNumber", form.invoiceNumber || createdPurchase.purchaseId);
        fd.append("invoiceDate", form.invoiceDate || form.purchaseDate);
        fd.append("amount", String((createdPurchase.grandTotal || 0) / 100));
        const gst =
          (createdPurchase.cgstAmount || 0) +
          (createdPurchase.sgstAmount || 0) +
          (createdPurchase.igstAmount || 0);
        fd.append("gstAmount", String(gst / 100));
        fd.append("status", form.paymentStatus === "paid" ? "paid" : "pending");
        fd.append("file", invoiceFile);
        await fetch("/api/invoices", { method: "POST", body: fd });
      }

      toast({ title: "Purchase & bill details recorded", variant: "success" });
      setOpen(false);
      setInvoiceFile(null);
      if (preselectedRequestId) {
        router.replace("/admin/purchases", { scroll: false });
      }
      void load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/purchases/${editTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Purchase bill, GST, warranty & part details updated", variant: "success" });
        setEditTarget(null);
        void load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget?.product?._id) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/inventory/receive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: receiveTarget.product._id,
          quantity: Number(receiveQty),
          purchaseId: receiveTarget._id,
          remarks:
            receiveRemarks ||
            `Received from ${receiveTarget.purchaseId} (Bill: ${receiveTarget.invoiceNumber || "N/A"})`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Receive failed", description: json.error, variant: "destructive" });
      } else {
        toast({
          title: "Stock updated & assets registered",
          description: `Received ${receiveQty} units into inventory.`,
          variant: "success",
        });
        setReceiveTarget(null);
        setReceiveRemarks("");
        void load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const columns: LegacyColumnDef<PurchaseRow, unknown>[] = [
    {
      accessorKey: "purchaseId",
      header: "Purchase ID",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.purchaseId}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.request?.requestId || "Direct Office Stock"}
          </div>
        </div>
      ),
    },
    {
      id: "product",
      header: "Product & Part No.",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs font-mono text-muted-foreground">
            Part#: {row.original.partNumber || row.original.product?.partNumber || "—"} · Qty:{" "}
            {row.original.receivedQuantity || 0}/{row.original.quantity}
          </div>
        </div>
      ),
    },
    {
      id: "vendor",
      header: "Vendor & GSTIN",
      cell: ({ row }) => (
        <div>
          <div>{row.original.vendor?.companyName || "—"}</div>
          <div className="text-xs font-mono text-muted-foreground">
            {row.original.vendorGstin || row.original.vendor?.gstin || "No GSTIN"}
          </div>
        </div>
      ),
    },
    {
      id: "invoice",
      header: "Bill / Invoice",
      cell: ({ row }) => (
        <div className="text-xs">
          <div className="font-medium">{row.original.invoiceNumber || "—"}</div>
          <div className="text-muted-foreground">{formatDate(row.original.purchaseDate)}</div>
        </div>
      ),
    },
    {
      id: "warranty",
      header: "Warranty",
      cell: ({ row }) =>
        row.original.warrantyEndDate ? (
          <div className="text-xs">
            <div>Till {formatDate(row.original.warrantyEndDate)}</div>
            {row.original.warrantyMonths ? (
              <div className="text-muted-foreground">{row.original.warrantyMonths} mos</div>
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      id: "grandTotal",
      header: "Bill Amount",
      cell: ({ row }) => {
        const gst =
          (row.original.cgstAmount || 0) +
          (row.original.sgstAmount || 0) +
          (row.original.igstAmount || 0);
        return (
          <div>
            <div className="font-semibold">{formatCurrency(row.original.grandTotal, true)}</div>
            <div className="text-xs text-muted-foreground">
              Incl. GST {formatCurrency(gst, true)} ({row.original.gstRate}%)
            </div>
          </div>
        );
      },
    },
    {
      id: "paymentStatus",
      header: "Payment",
      cell: ({ row }) => <StatusBadge status={row.original.paymentStatus} />,
    },
    {
      id: "status",
      header: "Order Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const remaining = Math.max(
          0,
          (row.original.quantity || 0) - (row.original.receivedQuantity || 0),
        );
        return (
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              title="Update Bill, GST, Part No & Warranty"
              onClick={() => {
                setEditTarget(row.original);
                setEditForm({
                  unitPriceRupees: (row.original.unitPrice || 0) / 100,
                  discountRupees: (row.original.discount || 0) / 100,
                  gstType: row.original.gstType,
                  gstRate: row.original.gstRate,
                  otherChargesRupees: (row.original.otherCharges || 0) / 100,
                  vendorGstin:
                    row.original.vendorGstin || row.original.vendor?.gstin || "",
                  partNumber:
                    row.original.partNumber || row.original.product?.partNumber || "",
                  invoiceNumber: row.original.invoiceNumber || "",
                  invoiceDate: row.original.invoiceDate
                    ? row.original.invoiceDate.slice(0, 10)
                    : "",
                  warrantyMonths: row.original.warrantyMonths ?? 12,
                  warrantyStartDate: row.original.warrantyStartDate
                    ? row.original.warrantyStartDate.slice(0, 10)
                    : "",
                  warrantyEndDate: row.original.warrantyEndDate
                    ? row.original.warrantyEndDate.slice(0, 10)
                    : "",
                  warrantyNotes: row.original.warrantyNotes || "",
                  paymentStatus: row.original.paymentStatus,
                  paidAmountRupees: (row.original.paidAmount || 0) / 100,
                  paymentMethod: "",
                  paymentReference: "",
                  status: row.original.status,
                  remarks: "",
                });
              }}
            >
              <Edit className="h-4 w-4" />
            </Button>
            {remaining > 0 && row.original.status !== "cancelled" && (
              <Button
                size="sm"
                variant="outline"
                title="Receive into Stock"
                onClick={() => {
                  setReceiveTarget(row.original);
                  setReceiveQty(remaining);
                }}
              >
                <PackageCheck className="h-3.5 w-3.5 mr-1 text-success" /> Receive
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase &amp; Bill Management"
        description="Record and update office purchases with Bill Amount, GST Number, Part No., Warranty, and Invoice attachment"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> Record Purchase
          </Button>
        }
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search PO ID, Part No., GSTIN, or Invoice #..."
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
        data={purchases}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      {/* Create Purchase Dialog */}
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen && preselectedRequestId) {
            router.replace("/admin/purchases", { scroll: false });
          }
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Office Purchase</DialogTitle>
            <DialogDescription>
              Enter complete purchase details: Part No., Vendor GSTIN, Bill Amount, GST, Warranty, and optional Bill PDF.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Approved Ticket / Request (Optional)</Label>
                <select
                  value={form.request}
                  onChange={(e) => {
                    const reqId = e.target.value;
                    const found = approvedRequests.find((r) => r._id === reqId);
                    setForm({
                      ...form,
                      request: reqId,
                      product: found?.product?._id || form.product,
                      partNumber: found?.product?.partNumber || form.partNumber,
                      quantity: found?.quantity || form.quantity,
                      department: found?.department?._id || form.department,
                    });
                  }}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="">Direct Office Stock Purchase</option>
                  {approvedRequests.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.requestId} — {r.product?.name} (Qty: {r.quantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Department</Label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!form.request && (
              <div className="space-y-1">
                <Label>Administrative Purchase Justification *</Label>
                <Input
                  value={form.purchaseJustification}
                  onChange={(e) => setForm({ ...form, purchaseJustification: e.target.value })}
                  placeholder="e.g., New workstation monitors & printer accessories for office"
                  required={!form.request}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Product *</Label>
                <select
                  value={form.product}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const p = products.find((x) => x._id === pid);
                    setForm({
                      ...form,
                      product: pid,
                      partNumber: p?.partNumber || p?.productCode || "",
                    });
                  }}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select product</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.productCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Part No. (SKU / Model Part #)</Label>
                <Input
                  value={form.partNumber}
                  onChange={(e) => setForm({ ...form, partNumber: e.target.value.toUpperCase() })}
                  placeholder="e.g. P2422H"
                />
              </div>
              <div className="space-y-1">
                <Label>Vendor *</Label>
                <select
                  value={form.vendor}
                  onChange={(e) => {
                    const vid = e.target.value;
                    const v = vendors.find((x) => x._id === vid);
                    setForm({
                      ...form,
                      vendor: vid,
                      vendorGstin: v?.gstin || "",
                    });
                  }}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select vendor</option>
                  {vendors.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.companyName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Vendor GST Number (GSTIN)</Label>
                <Input
                  value={form.vendorGstin}
                  onChange={(e) => setForm({ ...form, vendorGstin: e.target.value.toUpperCase() })}
                  placeholder="29ABCDE1234F1Z5"
                  maxLength={15}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Quantity *</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Unit Price (₹) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.unitPriceRupees}
                  onChange={(e) => setForm({ ...form, unitPriceRupees: Number(e.target.value) })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Discount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.discountRupees}
                  onChange={(e) => setForm({ ...form, discountRupees: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>GST Type *</Label>
                <select
                  value={form.gstType}
                  onChange={(e) =>
                    setForm({ ...form, gstType: e.target.value as "cgst_sgst" | "igst" })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="cgst_sgst">CGST + SGST</option>
                  <option value="igst">IGST</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>GST Rate (%) *</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={form.gstRate}
                  onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Other Charges (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.otherChargesRupees}
                  onChange={(e) => setForm({ ...form, otherChargesRupees: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="rounded-md bg-slate-50 border p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Taxable Amount:</span>
                <span>{formatCurrency(previewTotals.taxable, true)}</span>
              </div>
              {form.gstType === "cgst_sgst" ? (
                <div className="flex justify-between">
                  <span>CGST + SGST ({form.gstRate}%):</span>
                  <span>
                    {formatCurrency(previewTotals.cgst, true)} +{" "}
                    {formatCurrency(previewTotals.sgst, true)}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between">
                  <span>IGST ({form.gstRate}%):</span>
                  <span>{formatCurrency(previewTotals.igst, true)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm border-t pt-1">
                <span>Total Bill Amount:</span>
                <span className="text-primary">{formatCurrency(previewTotals.grandTotal, true)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Bill / Invoice Number</Label>
                <Input
                  value={form.invoiceNumber}
                  onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                  placeholder="INV-2026-001"
                />
              </div>
              <div className="space-y-1">
                <Label>Bill / Purchase Date</Label>
                <Input
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Payment Status</Label>
                <select
                  value={form.paymentStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      paymentStatus: e.target.value as PurchaseRow["paymentStatus"],
                    })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="partially_paid">Partially Paid</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
            </div>

            {/* Warranty & Serials */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t pt-3">
              <div className="space-y-1">
                <Label>Warranty (Months)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.warrantyMonths}
                  onChange={(e) => setForm({ ...form, warrantyMonths: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label>Warranty Start Date</Label>
                <Input
                  type="date"
                  value={form.warrantyStartDate}
                  onChange={(e) => setForm({ ...form, warrantyStartDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Warranty End Date (Auto if blank)</Label>
                <Input
                  type="date"
                  value={form.warrantyEndDate}
                  onChange={(e) => setForm({ ...form, warrantyEndDate: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Serial Numbers (Comma separated, for Fixed Assets)</Label>
                <Input
                  value={form.serialNumbersRaw}
                  onChange={(e) => setForm({ ...form, serialNumbersRaw: e.target.value })}
                  placeholder="SN-001, SN-002"
                />
              </div>
              <div className="space-y-1">
                <Label>Attach Bill / Invoice (PDF, PNG, JPEG)</Label>
                <Input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Remarks / Warranty Notes</Label>
              <Textarea
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Record Purchase"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit / Update Purchase Bill, GST, Part No, Warranty & Payment */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update Purchase {editTarget?.purchaseId}</DialogTitle>
            <DialogDescription>
              Update Bill Amount, GST Number, Part No., Warranty dates, or Payment status.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Part No.</Label>
                <Input
                  value={editForm.partNumber}
                  onChange={(e) =>
                    setEditForm({ ...editForm, partNumber: e.target.value.toUpperCase() })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Vendor GSTIN</Label>
                <Input
                  value={editForm.vendorGstin}
                  onChange={(e) =>
                    setEditForm({ ...editForm, vendorGstin: e.target.value.toUpperCase() })
                  }
                  maxLength={15}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Unit Price (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editForm.unitPriceRupees}
                  onChange={(e) =>
                    setEditForm({ ...editForm, unitPriceRupees: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>GST Rate (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={editForm.gstRate}
                  onChange={(e) =>
                    setEditForm({ ...editForm, gstRate: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Other Charges (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editForm.otherChargesRupees}
                  onChange={(e) =>
                    setEditForm({ ...editForm, otherChargesRupees: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Invoice Number</Label>
                <Input
                  value={editForm.invoiceNumber}
                  onChange={(e) => setEditForm({ ...editForm, invoiceNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Warranty (Months)</Label>
                <Input
                  type="number"
                  value={editForm.warrantyMonths}
                  onChange={(e) =>
                    setEditForm({ ...editForm, warrantyMonths: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Warranty End Date</Label>
                <Input
                  type="date"
                  value={editForm.warrantyEndDate}
                  onChange={(e) => setEditForm({ ...editForm, warrantyEndDate: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Payment Status</Label>
                <select
                  value={editForm.paymentStatus}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      paymentStatus: e.target.value as PurchaseRow["paymentStatus"],
                    })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="partially_paid">Partially Paid</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Paid Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editForm.paidAmountRupees}
                  onChange={(e) =>
                    setEditForm({ ...editForm, paidAmountRupees: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Payment Method</Label>
                <Input
                  placeholder="NEFT / RTGS / UPI / Cheque"
                  value={editForm.paymentMethod}
                  onChange={(e) => setEditForm({ ...editForm, paymentMethod: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Order Status</Label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="ordered">Ordered</option>
                  <option value="partially_received">Partially Received</option>
                  <option value="received">Received</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Updating..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Receive Purchased Stock */}
      <Dialog open={Boolean(receiveTarget)} onOpenChange={(o) => !o && setReceiveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive Purchased Stock — {receiveTarget?.purchaseId}</DialogTitle>
            <DialogDescription>
              Updates office stock ledger and auto-registers fixed assets &amp; warranties if applicable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReceiveStock} className="space-y-3">
            <div className="space-y-1">
              <Label>Quantity Received *</Label>
              <Input
                type="number"
                min={1}
                value={receiveQty}
                onChange={(e) => setReceiveQty(Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Remarks</Label>
              <Textarea
                value={receiveRemarks}
                onChange={(e) => setReceiveRemarks(e.target.value)}
                placeholder="Condition / delivery note reference..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReceiveTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Receiving..." : "Confirm Receipt into Stock"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AdminPurchasesPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading purchases...</div>}>
      <AdminPurchasesContent />
    </Suspense>
  );
}
