"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface MDAssetRow {
  _id: string;
  assetId: string;
  serialNumber: string;
  brand?: string;
  model?: string;
  product?: { name: string };
  assignedEmployee?: { firstName: string; lastName: string; employeeId: string };
  department?: { name: string };
  purchaseCost?: number;
  warrantyEndDate?: string;
  warrantyStatus: string;
  status: string;
}

export default function MDAssetsPage() {
  const [assets, setAssets] = useState<MDAssetRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/assets?limit=100")
      .then((r) => r.json())
      .then((j) => setAssets(j.data || []))
      .finally(() => setLoading(false));
  }, []);

  const columns: LegacyColumnDef<MDAssetRow, unknown>[] = [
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
      header: "Equipment",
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
      id: "assignee",
      header: "Assigned Employee",
      cell: ({ row }) =>
        row.original.assignedEmployee
          ? `${row.original.assignedEmployee.firstName} ${row.original.assignedEmployee.lastName} (${row.original.assignedEmployee.employeeId})`
          : "Unassigned",
    },
    {
      id: "dept",
      header: "Department",
      cell: ({ row }) => row.original.department?.name || "—",
    },
    {
      id: "cost",
      header: "Purchase Cost",
      cell: ({ row }) =>
        row.original.purchaseCost ? formatCurrency(row.original.purchaseCost, true) : "—",
    },
    {
      id: "warranty",
      header: "Warranty",
      cell: ({ row }) => (
        <div>
          <StatusBadge status={row.original.warrantyStatus} />
          <div className="text-xs text-muted-foreground mt-0.5">
            {formatDate(row.original.warrantyEndDate)}
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Asset Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="IT Assets &amp; Warranty Overview"
        description="Organization-wide fixed asset allocations and warranty status (view-only)"
        readOnlyBadge
      />

      <DataTable columns={columns} data={assets} loading={loading} />
    </div>
  );
}
