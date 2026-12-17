"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Send } from "lucide-react";

interface CategoryOpt {
  _id: string;
  name: string;
}

interface ProductOpt {
  _id: string;
  name: string;
  productCode: string;
  category?: { _id: string; name: string };
  unitOfMeasurement: string;
  availableStock: number;
}

function NewRequestForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [products, setProducts] = useState<ProductOpt[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [productId, setProductId] = useState(searchParams.get("product") || "");
  const [quantity, setQuantity] = useState(1);
  const [requiredDate, setRequiredDate] = useState("");
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/products?isActive=true&limit=100").then((r) => r.json()),
    ])
      .then(([catJson, prodJson]) => {
        setCategories(catJson.data || []);
        const prods: ProductOpt[] = prodJson.data || [];
        setProducts(prods);
        const preselected = searchParams.get("product");
        if (preselected) {
          const found = prods.find((p) => p._id === preselected);
          if (found?.category?._id) setSelectedCategory(found.category._id);
        }
      })
      .catch(() => {});
  }, [searchParams]);

  const filteredProducts = selectedCategory
    ? products.filter((p) => p.category?._id === selectedCategory)
    : products;

  const selectedProduct = products.find((p) => p._id === productId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: productId,
          quantity: Number(quantity),
          requiredDate,
          reason,
          remarks,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Submission failed", description: json.error, variant: "destructive" });
      } else {
        toast({
          title: "Request submitted",
          description: `Request ${json.data?.requestId || ""} sent for Admin review.`,
          variant: "success",
        });
        router.push("/employee/my-requests");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Request Office Product</CardTitle>
        <CardDescription>
          Submit a request for office supplies, furniture, or IT equipment. Admins will review and fulfill your request.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat">Category</Label>
              <select
                id="cat"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setProductId("");
                }}
                className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod">Product *</Label>
              <select
                id="prod"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                required
              >
                <option value="">Select product</option>
                {filteredProducts.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.availableStock} {p.unitOfMeasurement} available)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedProduct && (
            <div className="rounded-md bg-slate-50 border p-3 text-xs text-slate-600 flex justify-between">
              <span>
                Code: <strong>{selectedProduct.productCode}</strong> · Category:{" "}
                <strong>{selectedProduct.category?.name || "—"}</strong>
              </span>
              <span>
                Current stock:{" "}
                <strong>
                  {selectedProduct.availableStock} {selectedProduct.unitOfMeasurement}
                </strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="qty">Requested Quantity *</Label>
              <Input
                id="qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reqDate">Required By Date</Label>
              <Input
                id="reqDate"
                type="date"
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reason">Reason for Request *</Label>
            <Textarea
              id="reason"
              placeholder="Describe why this item is needed for your work..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="remarks">Additional Remarks</Label>
            <Textarea
              id="remarks"
              placeholder="Optional specifications or urgency notes..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <Send className="h-4 w-4 mr-2" />
              {submitting ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function EmployeeNewRequestPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="New Product Request"
        description="Request office supplies or IT hardware for your role"
      />
      <Suspense fallback={<div className="text-sm text-muted-foreground">Loading form...</div>}>
        <NewRequestForm />
      </Suspense>
    </div>
  );
}
