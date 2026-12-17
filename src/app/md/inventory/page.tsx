"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate } from "@/lib/utils";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface InventoryRow {
  _id: string;
  product?: {
    name: string;
    productCode: string;
    unitOfMeasurement: string;
    minimumStockLevel: number;
  };
  openingStock: number;
  receivedStock: number;
  issuedStock: number;
  damagedStock: number;
  availableStock: number;
}

interface MovementRow {
  _id: string;
  movementId: string;
  product?: { name: string };
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  performedBy?: { firstName: string; lastName: string };
  performedAt: string;
  remarks?: string;
}

interface BatchRow {
  _id: string;
  batchNumber: string;
  product?: { name: string };
  quantity: number;
  expiryDate?: string;
  isBlocked: boolean;
}

export default function MDInventoryPage() {
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/inventory").then((r) => r.json()),
      fetch("/api/stock-movements?limit=50").then((r) => r.json()),
      fetch("/api/inventory/batches").then((r) => r.json()),
    ])
      .then(([inv, mov, bat]) => {
        setInventory(inv.data || []);
        setMovements(mov.data || []);
        setBatches(bat.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const invCols: LegacyColumnDef<InventoryRow, unknown>[] = [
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
    { accessorKey: "openingStock", header: "Opening" },
    { accessorKey: "receivedStock", header: "Received" },
    { accessorKey: "issuedStock", header: "Issued" },
    { accessorKey: "damagedStock", header: "Damaged" },
    {
      id: "available",
      header: "Available",
      cell: ({ row }) => {
        const min = row.original.product?.minimumStockLevel ?? 0;
        const avail = row.original.availableStock;
        return (
          <div className="flex items-center gap-2">
            <span className={avail <= min ? "font-bold text-destructive" : "font-bold text-success"}>
              {avail} {row.original.product?.unitOfMeasurement || "pcs"}
            </span>
            {avail <= min && <Badge variant="destructive">Low</Badge>}
          </div>
        );
      },
    },
  ];

  const movCols: LegacyColumnDef<MovementRow, unknown>[] = [
    { accessorKey: "movementId", header: "Movement ID" },
    { id: "product", header: "Product", cell: ({ row }) => row.original.product?.name || "—" },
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
      header: "Change",
      cell: ({ row }) => `${row.original.previousQuantity} → ${row.original.newQuantity}`,
    },
    {
      id: "by",
      header: "Performed By",
      cell: ({ row }) =>
        row.original.performedBy
          ? `${row.original.performedBy.firstName} ${row.original.performedBy.lastName}`
          : "System",
    },
    {
      id: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.performedAt, "dd MMM yyyy HH:mm"),
    },
  ];

  const batchCols: LegacyColumnDef<BatchRow, unknown>[] = [
    { accessorKey: "batchNumber", header: "Batch #" },
    { id: "product", header: "Product", cell: ({ row }) => row.original.product?.name || "—" },
    { accessorKey: "quantity", header: "Qty" },
    {
      id: "expiry",
      header: "Expiry Date",
      cell: ({ row }) => formatDate(row.original.expiryDate),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        row.original.isBlocked ? (
          <Badge variant="destructive">Blocked / Expired</Badge>
        ) : (
          <Badge variant="success">Active</Badge>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory &amp; Stock Overview"
        description="Organization-wide stock levels, stock movements, and batch expiry status (view-only)"
        readOnlyBadge
      />

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Current Stock</TabsTrigger>
          <TabsTrigger value="movements">Stock Movements</TabsTrigger>
          <TabsTrigger value="batches">Expiring &amp; Batches</TabsTrigger>
        </TabsList>
        <TabsContent value="stock" className="pt-4">
          <DataTable columns={invCols} data={inventory} loading={loading} />
        </TabsContent>
        <TabsContent value="movements" className="pt-4">
          <DataTable columns={movCols} data={movements} loading={loading} />
        </TabsContent>
        <TabsContent value="batches" className="pt-4">
          <DataTable columns={batchCols} data={batches} loading={loading} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
