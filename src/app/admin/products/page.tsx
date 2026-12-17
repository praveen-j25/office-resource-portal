"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Edit } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface CategoryOpt {
  _id: string;
  name: string;
  code: string;
}

interface ProductRow {
  _id: string;
  productId: string;
  name: string;
  productCode: string;
  partNumber?: string;
  brand?: string;
  category?: { _id: string; name: string; code: string };
  description?: string;
  unitOfMeasurement: string;
  minimumStockLevel: number;
  reorderLevel: number;
  trackingType: "consumable" | "fixed_asset" | "batch_tracked";
  isActive: boolean;
  availableStock: number;
}

export default function AdminProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    productCode: "",
    partNumber: "",
    brand: "",
    category: "",
    description: "",
    unitOfMeasurement: "pcs",
    minimumStockLevel: 5,
    reorderLevel: 10,
    trackingType: "consumable" as "consumable" | "fixed_asset" | "batch_tracked",
    isActive: true,
  });

  const loadProducts = useCallback(async () => {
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
      void loadProducts();
    }, 0);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editing ? `/api/products/${editing._id}` : "/api/products";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      } else {
        toast({ title: editing ? "Product updated" : "Product created", variant: "success" });
        setOpen(false);
        setEditing(null);
        loadProducts();
      }
    } finally {
      setSubmitting(false);
    }
  };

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
    {
      accessorKey: "name",
      header: "Product Name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-slate-900">{row.original.name}</div>
          <div className="text-xs text-muted-foreground">{row.original.productId}</div>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: ({ row }) => row.original.category?.name || "—",
    },
    {
      id: "trackingType",
      header: "Tracking",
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
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <Button
          size="icon"
          variant="ghost"
          onClick={() => {
            setEditing(row.original);
            setForm({
              name: row.original.name,
              productCode: row.original.productCode,
              partNumber: row.original.partNumber || "",
              brand: row.original.brand || "",
              category: row.original.category?._id || "",
              description: row.original.description || "",
              unitOfMeasurement: row.original.unitOfMeasurement,
              minimumStockLevel: row.original.minimumStockLevel,
              reorderLevel: row.original.reorderLevel,
              trackingType: row.original.trackingType,
              isActive: row.original.isActive,
            });
            setOpen(true);
          }}
        >
          <Edit className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalogue"
        description="Manage office products, tracking types, stock thresholds and availability"
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setForm({
                name: "",
                productCode: "",
                partNumber: "",
                brand: "",
                category: categories[0]?._id || "",
                description: "",
                unitOfMeasurement: "pcs",
                minimumStockLevel: 5,
                reorderLevel: 10,
                trackingType: "consumable",
                isActive: true,
              });
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-2" /> Add Product
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search products by name or code..."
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Product" : "Add New Product"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Product Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Product Code *</Label>
                <Input
                  value={form.productCode}
                  onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                  placeholder="ELEC-MON-27"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Part No. (SKU)</Label>
                <Input
                  value={form.partNumber}
                  onChange={(e) => setForm({ ...form, partNumber: e.target.value.toUpperCase() })}
                  placeholder="e.g. P2422H"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Brand</Label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g. Dell, HP"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  required
                >
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Tracking Type *</Label>
                <select
                  value={form.trackingType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      trackingType: e.target.value as ProductRow["trackingType"],
                    })
                  }
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="consumable">Consumable</option>
                  <option value="fixed_asset">Fixed Asset (Serial Tracked)</option>
                  <option value="batch_tracked">Batch Tracked (Expiry)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Unit *</Label>
                <Input
                  value={form.unitOfMeasurement}
                  onChange={(e) => setForm({ ...form, unitOfMeasurement: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Min Stock</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.minimumStockLevel}
                  onChange={(e) => setForm({ ...form, minimumStockLevel: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Reorder Level</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.reorderLevel}
                  onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Active in catalogue
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Save Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
