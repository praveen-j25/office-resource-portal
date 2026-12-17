"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { Ban, CheckCircle } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface BatchRow {
  _id: string;
  product?: { name: string; productCode: string; unitOfMeasurement: string };
  batchNumber: string;
  quantity: number;
  expiryDate?: string;
  receivedDate: string;
  isBlocked: boolean;
  blockReason?: string;
}

export default function AdminExpiryPage() {
  const { toast } = useToast();
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/inventory/batches?filter=${filter}`);
      const json = await res.json();
      if (res.ok) setBatches(json.data || []);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const toggleBlock = async (batch: BatchRow) => {
    const res = await fetch("/api/inventory/batches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: batch._id,
        isBlocked: !batch.isBlocked,
        blockReason: !batch.isBlocked ? "Manually blocked by Admin" : undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Error", description: json.error, variant: "destructive" });
    } else {
      toast({ title: batch.isBlocked ? "Batch unblocked" : "Batch blocked", variant: "success" });
      load();
    }
  };

  const columns: LegacyColumnDef<BatchRow, unknown>[] = [
    { accessorKey: "batchNumber", header: "Batch #" },
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => row.original.product?.name || "—",
    },
    {
      id: "qty",
      header: "Remaining Qty",
      cell: ({ row }) =>
        `${row.original.quantity} ${row.original.product?.unitOfMeasurement || "pcs"}`,
    },
    {
      id: "expiry",
      header: "Expiry Date",
      cell: ({ row }) => {
        if (!row.original.expiryDate) return "N/A";
        const exp = new Date(row.original.expiryDate);
        const days = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        return (
          <div className="flex items-center gap-2">
            <span>{formatDate(exp)}</span>
            {days < 0 ? (
              <Badge variant="destructive">Expired</Badge>
            ) : days <= 7 ? (
              <Badge variant="destructive">{days}d left</Badge>
            ) : days <= 30 ? (
              <Badge variant="warning">{days}d left</Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "blocked",
      header: "Issue Status",
      cell: ({ row }) =>
        row.original.isBlocked ? (
          <Badge variant="destructive">Blocked</Badge>
        ) : (
          <Badge variant="success">Issuable</Badge>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <Button size="sm" variant="outline" onClick={() => toggleBlock(row.original)}>
          {row.original.isBlocked ? (
            <>
              <CheckCircle className="h-3.5 w-3.5 mr-1 text-success" /> Unblock
            </>
          ) : (
            <>
              <Ban className="h-3.5 w-3.5 mr-1 text-destructive" /> Block
            </>
          )}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Batch &amp; Expiry Management"
        description="Track batch expiry dates (30/15/7/0 day thresholds) and prevent expired stock issuance"
      />

      <div className="flex gap-2">
        {["all", "expiring", "expired", "blocked"].map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
            className="capitalize"
          >
            {f === "expiring" ? "Expiring Soon (30d)" : f}
          </Button>
        ))}
      </div>

      <DataTable columns={columns} data={batches} loading={loading} />
    </div>
  );
}
