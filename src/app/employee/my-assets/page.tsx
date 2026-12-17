"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { formatDate } from "@/lib/utils";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface MyAssetRow {
  _id: string;
  assetId: string;
  serialNumber: string;
  brand?: string;
  model?: string;
  product?: { name: string; productCode: string };
  condition: string;
  status: string;
  warrantyEndDate?: string;
  warrantyStatus: string;
  location?: string;
}

export default function EmployeeMyAssetsPage() {
  const [assets, setAssets] = useState<MyAssetRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/assets?limit=50")
      .then((r) => r.json())
      .then((j) => setAssets(j.data || []))
      .finally(() => setLoading(false));
  }, []);

  const columns: LegacyColumnDef<MyAssetRow, unknown>[] = [
    { accessorKey: "assetId", header: "Asset ID" },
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
      accessorKey: "serialNumber",
      header: "Serial Number",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.serialNumber}</span>,
    },
    {
      id: "condition",
      header: "Condition",
      cell: ({ row }) => <span className="capitalize">{row.original.condition}</span>,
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
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Assets"
        description="IT equipment and fixed assets currently assigned to you"
      />

      <DataTable
        columns={columns}
        data={assets}
        loading={loading}
        emptyTitle="No assigned assets"
        emptyDescription="You currently have no IT equipment or fixed assets assigned to your profile."
      />
    </div>
  );
}
