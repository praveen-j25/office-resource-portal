"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, PlusCircle } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface ProductRow {
  _id: string;
  productId: string;
  name: string;
  productCode: string;
  category?: { _id: string; name: string };
  unitOfMeasurement: string;
  trackingType: string;
  availableStock: number;
}

export default function EmployeeProductsPage() {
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
        isActive: "true",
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
    { accessorKey: "name", header: "Product" },
    {
      id: "category",
      header: "Category",
      cell: ({ row }) => row.original.category?.name || "—",
    },
    {
      id: "availability",
      header: "Availability",
      cell: ({ row }) =>
        row.original.availableStock > 0 ? (
          <Badge variant="success">
            In Stock ({row.original.availableStock} {row.original.unitOfMeasurement})
          </Badge>
        ) : (
          <Badge variant="warning">Purchase Required (0 available)</Badge>
        ),
    },
    {
      id: "action",
      header: "Request",
      cell: ({ row }) => (
        <Link href={`/employee/new-request?product=${row.original._id}`}>
          <Button size="sm" variant="outline">
            <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Request
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalogue"
        description="Browse available office products and submit a resource request"
        actions={
          <Link href="/employee/new-request">
            <Button>
              <PlusCircle className="h-4 w-4 mr-2" /> New Product Request
            </Button>
          </Link>
        }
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
