"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface MovementRow {
  _id: string;
  movementId: string;
  product?: { name: string; productCode: string; unitOfMeasurement: string };
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  performedBy?: { firstName: string; lastName: string; employeeId: string };
  performedAt: string;
  remarks?: string;
}

export default function AdminStockMovementsPage() {
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "20",
        ...(typeFilter ? { movementType: typeFilter } : {}),
      });
      const res = await fetch(`/api/stock-movements?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setMovements(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const columns: LegacyColumnDef<MovementRow, unknown>[] = [
    { accessorKey: "movementId", header: "Movement ID" },
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs text-muted-foreground">{row.original.product?.productCode}</div>
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize">
          {row.original.movementType}
        </Badge>
      ),
    },
    {
      id: "qty",
      header: "Qty Change",
      cell: ({ row }) => (
        <span className="font-semibold">
          {row.original.previousQuantity} → {row.original.newQuantity} ({row.original.quantity > 0 ? `+${row.original.quantity}` : row.original.quantity})
        </span>
      ),
    },
    {
      id: "actor",
      header: "Performed By",
      cell: ({ row }) =>
        row.original.performedBy
          ? `${row.original.performedBy.firstName} ${row.original.performedBy.lastName}`
          : "System",
    },
    {
      id: "date",
      header: "Date & Time",
      cell: ({ row }) => formatDate(row.original.performedAt, "dd MMM yyyy HH:mm"),
    },
    {
      accessorKey: "remarks",
      header: "Remarks",
      cell: ({ row }) => row.original.remarks || "—",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movements"
        description="Immutable auditable ledger of every stock receipt, issue, return, damage, and adjustment"
      />

      <div>
        <select
          aria-label="Filter by movement type"
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Movement Types</option>
          <option value="opening">Opening</option>
          <option value="received">Received</option>
          <option value="issued">Issued</option>
          <option value="returned">Returned</option>
          <option value="damaged">Damaged</option>
          <option value="adjustment">Adjustment</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={movements}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </div>
  );
}
