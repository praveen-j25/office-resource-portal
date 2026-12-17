"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Search, FileText } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface MDPurchaseRow {
  _id: string;
  purchaseId: string;
  vendor?: { companyName: string; gstin?: string };
  vendorGstin?: string;
  product?: { name: string; partNumber?: string };
  partNumber?: string;
  quantity: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  grandTotal: number;
  paymentStatus: string;
  status: string;
  invoiceNumber?: string;
  invoiceAttachment?: string;
  warrantyEndDate?: string;
  purchaseDate: string;
}

export default function MDPurchasesPage() {
  const [purchases, setPurchases] = useState<MDPurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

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
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const columns: LegacyColumnDef<MDPurchaseRow, unknown>[] = [
    { accessorKey: "purchaseId", header: "Purchase ID" },
    {
      id: "product",
      header: "Product & Part No.",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            {row.original.product?.name || "—"} (×{row.original.quantity})
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            Part#: {row.original.partNumber || row.original.product?.partNumber || "—"}
          </div>
        </div>
      ),
    },
    {
      id: "vendor",
      header: "Vendor & GSTIN",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.vendor?.companyName || "—"}</div>
          <div className="text-xs font-mono text-muted-foreground">
            {row.original.vendorGstin || row.original.vendor?.gstin || "—"}
          </div>
        </div>
      ),
    },
    {
      id: "invoice",
      header: "Invoice",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>{row.original.invoiceNumber || "—"}</div>
          {row.original.invoiceAttachment && (
            <a
              href={row.original.invoiceAttachment}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline mt-0.5"
            >
              <FileText className="h-3 w-3" /> Attachment
            </a>
          )}
        </div>
      ),
    },
    {
      id: "gst",
      header: "GST",
      cell: ({ row }) =>
        formatCurrency(
          (row.original.cgstAmount || 0) +
            (row.original.sgstAmount || 0) +
            (row.original.igstAmount || 0),
          true,
        ),
    },
    {
      id: "warranty",
      header: "Warranty",
      cell: ({ row }) =>
        row.original.warrantyEndDate ? formatDate(row.original.warrantyEndDate) : "—",
    },
    {
      id: "total",
      header: "Bill Amount",
      cell: ({ row }) => (
        <span className="font-semibold">{formatCurrency(row.original.grandTotal, true)}</span>
      ),
    },
    {
      id: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.purchaseDate),
    },
    {
      id: "payment",
      header: "Payment",
      cell: ({ row }) => <StatusBadge status={row.original.paymentStatus} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Purchases &amp; Invoices"
        description="Organization-wide procurement, GSTIN, invoice attachments and payment visibility (view-only)"
        readOnlyBadge
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search PO ID or Invoice #..."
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
    </div>
  );
}
