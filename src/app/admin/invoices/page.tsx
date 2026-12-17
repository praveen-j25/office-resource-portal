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
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Upload, FileText } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface InvoiceRow {
  _id: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  purchase?: { _id: string; purchaseId: string };
  vendor?: { _id: string; companyName: string; gstin?: string };
  amount: number;
  gstAmount: number;
  status: string;
  fileUrl: string;
  originalName: string;
}

export default function AdminInvoicesPage() {
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [purchases, setPurchases] = useState<
    { _id: string; purchaseId: string; vendor?: { _id: string; companyName: string }; grandTotal: number; cgstAmount: number; sgstAmount: number; igstAmount: number }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [purchaseId, setPurchaseId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("0");
  const [gstAmount, setGstAmount] = useState("0");
  const [status, setStatus] = useState("pending");
  const [file, setFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, purRes] = await Promise.all([
        fetch("/api/invoices"),
        fetch("/api/purchases?limit=100"),
      ]);
      const invJson = await invRes.json();
      const purJson = await purRes.json();
      if (invRes.ok) setInvoices(invJson.data || []);
      if (purRes.ok) setPurchases(purJson.data || []);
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

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast({ title: "Missing file", description: "Please select a PDF or image invoice", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("purchase", purchaseId);
      fd.append("vendor", vendorId);
      fd.append("invoiceNumber", invoiceNumber);
      fd.append("invoiceDate", invoiceDate);
      fd.append("amount", amount);
      fd.append("gstAmount", gstAmount);
      fd.append("status", status);
      fd.append("file", file);

      const res = await fetch("/api/invoices", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Upload failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Invoice uploaded securely", variant: "success" });
        setOpen(false);
        setFile(null);
        setInvoiceNumber("");
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const columns: LegacyColumnDef<InvoiceRow, unknown>[] = [
    { accessorKey: "invoiceId", header: "Invoice ID" },
    { accessorKey: "invoiceNumber", header: "Invoice #" },
    {
      id: "purchase",
      header: "Purchase Order",
      cell: ({ row }) => row.original.purchase?.purchaseId || "—",
    },
    {
      id: "vendor",
      header: "Vendor",
      cell: ({ row }) => row.original.vendor?.companyName || "—",
    },
    {
      id: "date",
      header: "Invoice Date",
      cell: ({ row }) => formatDate(row.original.invoiceDate),
    },
    {
      id: "amount",
      header: "Amount (incl. GST)",
      cell: ({ row }) => (
        <div>
          <div className="font-semibold">{formatCurrency(row.original.amount, true)}</div>
          <div className="text-xs text-muted-foreground">
            GST: {formatCurrency(row.original.gstAmount, true)}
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
      id: "file",
      header: "Document",
      cell: ({ row }) => (
        <a
          href={row.original.fileUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <FileText className="h-3.5 w-3.5" /> View Private File
        </a>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoice Management"
        description="Upload and access private purchase invoices (restricted to Admin &amp; MD accounts)"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Upload className="h-4 w-4 mr-2" /> Upload Invoice
          </Button>
        }
      />

      <DataTable columns={columns} data={invoices} loading={loading} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Purchase Invoice</DialogTitle>
            <DialogDescription>
              Invoice files are stored privately and never exposed via public URLs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpload} className="space-y-3">
            <div className="space-y-1">
              <Label>Purchase Order *</Label>
              <select
                value={purchaseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPurchaseId(id);
                  const p = purchases.find((x) => x._id === id);
                  if (p) {
                    setVendorId(p.vendor?._id || "");
                    setAmount(String((p.grandTotal || 0) / 100));
                    const gst = (p.cgstAmount || 0) + (p.sgstAmount || 0) + (p.igstAmount || 0);
                    setGstAmount(String(gst / 100));
                  }
                }}
                className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                required
              >
                <option value="">Select purchase order</option>
                {purchases.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.purchaseId} — {p.vendor?.companyName} ({formatCurrency(p.grandTotal, true)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Invoice Number *</Label>
                <Input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Invoice Date *</Label>
                <Input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Total Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>GST Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={gstAmount}
                  onChange={(e) => setGstAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Invoice File (PDF, PNG, JPEG) *</Label>
              <Input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Uploading..." : "Upload Invoice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
