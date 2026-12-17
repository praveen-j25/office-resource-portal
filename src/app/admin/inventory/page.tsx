"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface InventoryRow {
  _id: string;
  product?: {
    _id: string;
    name: string;
    productCode: string;
    unitOfMeasurement: string;
    minimumStockLevel: number;
    trackingType: string;
  };
  openingStock: number;
  receivedStock: number;
  issuedStock: number;
  returnedStock: number;
  damagedStock: number;
  adjustmentStock: number;
  availableStock: number;
}

export default function AdminInventoryPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [products, setProducts] = useState<{ _id: string; name: string; productCode: string; trackingType: string }[]>([]);
  const [purchases, setPurchases] = useState<{ _id: string; purchaseId: string; product?: { _id: string; name: string }; quantity: number }[]>([]);
  const [requests, setRequests] = useState<{ _id: string; requestId: string; product?: { _id: string; name: string }; quantity: number }[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"receive" | "issue" | "adjust" | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [receiveForm, setReceiveForm] = useState({
    product: "",
    quantity: 1,
    purchaseId: "",
    batchNumber: "",
    expiryDate: "",
    remarks: "",
  });
  const [issueForm, setIssueForm] = useState({
    product: "",
    quantity: 1,
    requestId: "",
    remarks: "",
  });
  const [adjustForm, setAdjustForm] = useState({
    product: "",
    movementType: "adjustment" as "returned" | "damaged" | "adjustment",
    quantityDelta: 1,
    remarks: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inventory");
      const json = await res.json();
      if (res.ok) setItems(json.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    Promise.all([
      fetch("/api/products?limit=100").then((r) => r.json()),
      fetch("/api/purchases?limit=100").then((r) => r.json()),
      fetch("/api/requests?limit=100").then((r) => r.json()),
    ])
      .then(([p, po, req]) => {
        setProducts(p.data || []);
        setPurchases(po.data || []);
        setRequests(req.data || []);
      })
      .catch(() => {});
    return () => clearTimeout(t);
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    setSubmitting(true);
    try {
      const endpoint =
        mode === "receive"
          ? "/api/inventory/receive"
          : mode === "issue"
            ? "/api/inventory/issue"
            : "/api/inventory/adjust";
      const payload =
        mode === "receive" ? receiveForm : mode === "issue" ? issueForm : adjustForm;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Operation failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: json.message || "Inventory updated", variant: "success" });
        setMode(null);
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const columns: LegacyColumnDef<InventoryRow, unknown>[] = [
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.product?.productCode} · {row.original.product?.trackingType?.replace("_", " ")}
          </div>
        </div>
      ),
    },
    { accessorKey: "openingStock", header: "Opening" },
    { accessorKey: "receivedStock", header: "Received" },
    { accessorKey: "issuedStock", header: "Issued" },
    { accessorKey: "returnedStock", header: "Returned" },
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
            {avail <= min && <Badge variant="destructive">Low Stock</Badge>}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Management"
        description="Transactional stock-in, stock-out, returns, damages, and adjustments"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMode("receive")}>
              <ArrowDownToLine className="h-4 w-4 mr-2" /> Receive Stock
            </Button>
            <Button variant="outline" onClick={() => setMode("issue")}>
              <ArrowUpFromLine className="h-4 w-4 mr-2" /> Issue Stock
            </Button>
            <Button variant="secondary" onClick={() => setMode("adjust")}>
              <SlidersHorizontal className="h-4 w-4 mr-2" /> Adjust / Return / Damage
            </Button>
          </div>
        }
      />

      <DataTable columns={columns} data={items} loading={loading} />

      <Dialog open={Boolean(mode)} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              {mode === "receive"
                ? "Receive Stock"
                : mode === "issue"
                  ? "Issue Stock"
                  : "Adjust / Return / Write-off Stock"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "receive" && (
              <>
                <div className="space-y-1">
                  <Label>Purchase Order (Optional)</Label>
                  <select
                    value={receiveForm.purchaseId}
                    onChange={(e) => {
                      const poId = e.target.value;
                      const po = purchases.find((x) => x._id === poId);
                      setReceiveForm({
                        ...receiveForm,
                        purchaseId: poId,
                        product: po?.product?._id || receiveForm.product,
                        quantity: po?.quantity || receiveForm.quantity,
                      });
                    }}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  >
                    <option value="">Direct / Manual Receipt</option>
                    {purchases.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.purchaseId} — {p.product?.name} (Qty: {p.quantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Product *</Label>
                  <select
                    value={receiveForm.product}
                    onChange={(e) => setReceiveForm({ ...receiveForm, product: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                    required
                  >
                    <option value="">Select product</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.productCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Quantity *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={receiveForm.quantity}
                      onChange={(e) =>
                        setReceiveForm({ ...receiveForm, quantity: Number(e.target.value) })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Batch Number (If applicable)</Label>
                    <Input
                      value={receiveForm.batchNumber}
                      onChange={(e) =>
                        setReceiveForm({ ...receiveForm, batchNumber: e.target.value })
                      }
                      placeholder="BATCH-2026-01"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Expiry Date (If applicable)</Label>
                  <Input
                    type="date"
                    value={receiveForm.expiryDate}
                    onChange={(e) =>
                      setReceiveForm({ ...receiveForm, expiryDate: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Remarks</Label>
                  <Textarea
                    value={receiveForm.remarks}
                    onChange={(e) => setReceiveForm({ ...receiveForm, remarks: e.target.value })}
                  />
                </div>
              </>
            )}

            {mode === "issue" && (
              <>
                <div className="space-y-1">
                  <Label>Related Request (Optional)</Label>
                  <select
                    value={issueForm.requestId}
                    onChange={(e) => {
                      const reqId = e.target.value;
                      const rq = requests.find((x) => x._id === reqId);
                      setIssueForm({
                        ...issueForm,
                        requestId: reqId,
                        product: rq?.product?._id || issueForm.product,
                        quantity: rq?.quantity || issueForm.quantity,
                      });
                    }}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  >
                    <option value="">Manual Issue</option>
                    {requests.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.requestId} — {r.product?.name} (Qty: {r.quantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Product *</Label>
                  <select
                    value={issueForm.product}
                    onChange={(e) => setIssueForm({ ...issueForm, product: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                    required
                  >
                    <option value="">Select product</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.productCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    min={1}
                    value={issueForm.quantity}
                    onChange={(e) =>
                      setIssueForm({ ...issueForm, quantity: Number(e.target.value) })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Remarks</Label>
                  <Textarea
                    value={issueForm.remarks}
                    onChange={(e) => setIssueForm({ ...issueForm, remarks: e.target.value })}
                  />
                </div>
              </>
            )}

            {mode === "adjust" && (
              <>
                <div className="space-y-1">
                  <Label>Product *</Label>
                  <select
                    value={adjustForm.product}
                    onChange={(e) => setAdjustForm({ ...adjustForm, product: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                    required
                  >
                    <option value="">Select product</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.productCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Movement Type *</Label>
                    <select
                      value={adjustForm.movementType}
                      onChange={(e) =>
                        setAdjustForm({
                          ...adjustForm,
                          movementType: e.target.value as "returned" | "damaged" | "adjustment",
                        })
                      }
                      className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                    >
                      <option value="returned">Stock Return (+)</option>
                      <option value="damaged">Damaged / Write-off (-)</option>
                      <option value="adjustment">Audit Adjustment (+/-)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Quantity / Delta *</Label>
                    <Input
                      type="number"
                      value={adjustForm.quantityDelta}
                      onChange={(e) =>
                        setAdjustForm({ ...adjustForm, quantityDelta: Number(e.target.value) })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Audit Remarks *</Label>
                  <Textarea
                    value={adjustForm.remarks}
                    onChange={(e) => setAdjustForm({ ...adjustForm, remarks: e.target.value })}
                    required
                  />
                </div>
              </>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Processing..." : "Confirm Transaction"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
