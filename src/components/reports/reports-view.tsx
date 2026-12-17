"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { FileSpreadsheet, FileDown, Printer, RefreshCw } from "lucide-react";

type ReportType =
  | "monthly"
  | "purchases"
  | "stock"
  | "requests"
  | "warranty"
  | "vendors"
  | "audit";

const REPORT_TYPES: { id: ReportType; label: string }[] = [
  { id: "monthly", label: "Monthly Expense" },
  { id: "purchases", label: "Product Purchases" },
  { id: "stock", label: "Inventory & Stock" },
  { id: "requests", label: "Employee Requests" },
  { id: "warranty", label: "Warranty & Assets" },
  { id: "vendors", label: "Vendor Spend" },
  { id: "audit", label: "Audit Trail" },
];

interface ReportResponse {
  title: string;
  subtitle: string;
  columns: { label: string; key: string }[];
  rows: Record<string, string | number>[];
  summary: Record<string, string | number>;
  summaryLines: string[];
}

export function ReportsView({ readOnlyBadge = false }: { readOnlyBadge?: boolean }) {
  const { toast } = useToast();
  const [type, setType] = useState<ReportType>("monthly");
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [product, setProduct] = useState("");
  const [vendor, setVendor] = useState("");
  const [department, setDepartment] = useState("");

  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);
  const [vendors, setVendors] = useState<{ _id: string; companyName: string }[]>([]);
  const [departments, setDepartments] = useState<{ _id: string; name: string }[]>([]);

  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/products?limit=100").then((r) => r.json()),
      fetch("/api/vendors").then((r) => r.json()),
      fetch("/api/departments").then((r) => r.json()),
    ])
      .then(([p, v, d]) => {
        setProducts(p.data || []);
        setVendors(v.data || []);
        setDepartments(d.data || []);
      })
      .catch(() => {});
  }, []);

  const buildQueryString = useCallback(
    (format?: "excel" | "pdf") => {
      const qs = new URLSearchParams();
      if (type === "monthly") {
        qs.set("month", month);
        qs.set("year", year);
      } else {
        if (from) qs.set("from", from);
        if (to) qs.set("to", to);
      }
      if (product) qs.set("product", product);
      if (vendor) qs.set("vendor", vendor);
      if (department) qs.set("department", department);
      if (format) qs.set("format", format);
      return qs.toString();
    },
    [type, month, year, from, to, product, vendor, department],
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/${type}?${buildQueryString()}`);
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Report error", description: json.error, variant: "destructive" });
      } else {
        setReport(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, [type, buildQueryString, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReport();
    }, 0);
    return () => clearTimeout(t);
  }, [loadReport]);

  const handleDownload = (format: "excel" | "pdf") => {
    const url = `/api/reports/${type}?${buildQueryString(format)}`;
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports &amp; Analytics"
        description="Generate financial, procurement, inventory, warranty, and audit reports from live database records"
        readOnlyBadge={readOnlyBadge}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => handleDownload("excel")}>
              <FileSpreadsheet className="h-4 w-4 mr-2 text-success" /> Export Excel
            </Button>
            <Button variant="outline" onClick={() => handleDownload("pdf")}>
              <FileDown className="h-4 w-4 mr-2 text-destructive" /> Export PDF
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-2" /> Print
            </Button>
          </div>
        }
      />

      {/* Report Type Selector */}
      <div className="flex flex-wrap gap-2 no-print">
        {REPORT_TYPES.map((rt) => (
          <Button
            key={rt.id}
            size="sm"
            variant={type === rt.id ? "default" : "outline"}
            onClick={() => setType(rt.id)}
          >
            {rt.label}
          </Button>
        ))}
      </div>

      {/* Filters */}
      <Card className="no-print">
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          {type === "monthly" ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Month</Label>
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  {Array.from({ length: 12 }).map((_, i) => (
                    <option key={i + 1} value={String(i + 1)}>
                      {new Date(2026, i, 1).toLocaleString("en-IN", { month: "long" })}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Year</Label>
                <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <Label className="text-xs">From Date</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">To Date</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}

          <div className="space-y-1">
            <Label className="text-xs">Product</Label>
            <select
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Vendor</Label>
            <select
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="">All Vendors</option>
              {vendors.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Department</Label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <Button variant="outline" onClick={loadReport}>
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </CardContent>
      </Card>

      {/* Report Data */}
      <Card>
        <CardHeader>
          <CardTitle>{report?.title || "Report"}</CardTitle>
          <CardDescription>{report?.subtitle}</CardDescription>
          {report?.summaryLines && report.summaryLines.length > 0 && (
            <div className="pt-2 space-y-1">
              {report.summaryLines.map((line, i) => (
                <div key={i} className="text-sm font-semibold text-primary">
                  {line}
                </div>
              ))}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !report || report.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No records found for the selected criteria.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {report.columns.map((c) => (
                      <TableHead key={c.key}>{c.label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((r, rIdx) => (
                    <TableRow key={rIdx}>
                      {report.columns.map((c) => (
                        <TableCell key={c.key}>{String(r[c.key] ?? "")}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
