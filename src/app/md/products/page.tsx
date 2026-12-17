"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface ProductRow {
  _id: string;
  productId: string;
  name: string;
  productCode: string;
  partNumber?: string;
  brand?: string;
  category?: { name: string };
  unitOfMeasurement: string;
  minimumStockLevel: number;
  trackingType: string;
  isActive: boolean;
  availableStock: number;
}

export default function MDProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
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
        ...(categoryFilter ? { category: categoryFilter } : {}),
      });
      const res = await fetch(`/api/products?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setProducts(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter]);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((j) => setCategories(j.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const columns: LegacyColumnDef<ProductRow, unknown>[] = [
    { accessorKey: "productCode", header: "Code" },
    {
      id: "partNumber",
      header: "Part No. / Brand",
      cell: ({ row }) => (
        <div className="text-xs">
          <div className="font-mono font-medium">{row.original.partNumber || "—"}</div>
          <div className="text-muted-foreground">{row.original.brand || ""}</div>
        </div>
      ),
    },
    { accessorKey: "name", header: "Product Name" },
    {
      id: "category",
      header: "Category",
      cell: ({ row }) => row.original.category?.name || "—",
    },
    {
      id: "trackingType",
      header: "Tracking Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize">
          {row.original.trackingType.replace("_", " ")}
        </Badge>
      ),
    },
    {
      id: "availableStock",
      header: "Available Stock",
      cell: ({ row }) => {
        const isLow = row.original.availableStock <= row.original.minimumStockLevel;
        return (
          <span className={isLow ? "font-semibold text-destructive" : "font-semibold text-success"}>
            {row.original.availableStock} {row.original.unitOfMeasurement}
          </span>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? "active" : "inactive"} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalogue"
        description="Organization-wide product catalogue &amp; stock levels (view-only)"
        readOnlyBadge
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search products..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        data={products}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </div>
  );
}
