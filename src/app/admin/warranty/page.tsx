"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface WarrantyRow {
  _id: string;
  asset?: {
    assetId: string;
    serialNumber: string;
    product?: { name: string };
    assignedEmployee?: { firstName: string; lastName: string };
  };
  warrantyStartDate: string;
  warrantyEndDate: string;
  status: string;
  repairHistory: { date: string; issue: string; resolution: string; cost: number }[];
}

export default function AdminWarrantyPage() {
  const [records, setRecords] = useState<WarrantyRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      fetch(`/api/warranty${qs}`)
        .then((r) => r.json())
        .then((j) => setRecords(j.data || []))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, [statusFilter]);

  const columns: LegacyColumnDef<WarrantyRow, unknown>[] = [
    {
      id: "asset",
      header: "Asset & Serial",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            {row.original.asset?.product?.name || "—"} ({row.original.asset?.assetId})
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            SN: {row.original.asset?.serialNumber}
          </div>
        </div>
      ),
    },
    {
      id: "assignee",
      header: "Assigned To",
      cell: ({ row }) =>
        row.original.asset?.assignedEmployee
          ? `${row.original.asset.assignedEmployee.firstName} ${row.original.asset.assignedEmployee.lastName}`
          : "Unassigned",
    },
    {
      id: "period",
      header: "Warranty Period",
      cell: ({ row }) =>
        `${formatDate(row.original.warrantyStartDate)} – ${formatDate(row.original.warrantyEndDate)}`,
    },
    {
      id: "repairs",
      header: "Repairs",
      cell: ({ row }) => {
        const repairs = row.original.repairHistory || [];
        const cost = repairs.reduce((s, r) => s + (r.cost || 0), 0);
        return `${repairs.length} (${formatCurrency(cost, true)})`;
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warranty Management"
        description="Track active, expiring (60/30/7d), expired warranties and asset repair history"
      />

      <div>
        <select
          aria-label="Filter by warranty status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Warranty Statuses</option>
          <option value="active">Active</option>
          <option value="expiring_soon">Expiring Soon</option>
          <option value="expired">Expired</option>
          <option value="under_repair">Under Repair</option>
          <option value="replaced">Replaced</option>
        </select>
      </div>

      <DataTable columns={columns} data={records} loading={loading} />
    </div>
  );
}
