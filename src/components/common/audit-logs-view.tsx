"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { Search } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface AuditRow {
  _id: string;
  userId?: { firstName: string; lastName: string; employeeId: string; email: string };
  userRole?: string;
  action: string;
  module: string;
  recordModel?: string;
  timestamp: string;
  ipAddress?: string;
  success: boolean;
  errorMessage?: string;
}

export function AuditLogsView({ readOnlyBadge = false }: { readOnlyBadge?: boolean }) {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState("");
  const [actionSearch, setActionSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "25",
        ...(moduleFilter ? { module: moduleFilter } : {}),
        ...(actionSearch ? { action: actionSearch } : {}),
      });
      const res = await fetch(`/api/audit-logs?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setLogs(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, moduleFilter, actionSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const columns: LegacyColumnDef<AuditRow, unknown>[] = [
    {
      id: "timestamp",
      header: "Timestamp",
      cell: ({ row }) => formatDate(row.original.timestamp, "dd MMM yyyy HH:mm:ss"),
    },
    {
      id: "user",
      header: "Actor",
      cell: ({ row }) =>
        row.original.userId ? (
          <div>
            <div className="font-medium">
              {row.original.userId.firstName} {row.original.userId.lastName}
            </div>
            <div className="text-xs text-muted-foreground">
              {row.original.userId.employeeId} ({row.original.userRole || "—"})
            </div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">System / Unauthenticated</span>
        ),
    },
    {
      accessorKey: "module",
      header: "Module",
      cell: ({ row }) => <Badge variant="outline">{row.original.module}</Badge>,
    },
    { accessorKey: "action", header: "Action" },
    {
      id: "status",
      header: "Outcome",
      cell: ({ row }) => (
        <Badge variant={row.original.success ? "success" : "destructive"}>
          {row.original.success ? "Success" : "Failed"}
        </Badge>
      ),
    },
    {
      accessorKey: "ipAddress",
      header: "IP Address",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.ipAddress || "—"}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit &amp; Activity Logs"
        description="Append-only security and operational trail across authentication, requests, purchases, stock, and assets"
        readOnlyBadge={readOnlyBadge}
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Filter by action (e.g., LOGIN, PURCHASE)..."
            value={actionSearch}
            onChange={(e) => {
              setActionSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by module"
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Modules</option>
          <option value="auth">Authentication</option>
          <option value="users">Users</option>
          <option value="products">Products</option>
          <option value="requests">Requests</option>
          <option value="purchases">Purchases</option>
          <option value="invoices">Invoices</option>
          <option value="inventory">Inventory</option>
          <option value="assets">Assets</option>
          <option value="reports">Reports</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={logs}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </div>
  );
}
