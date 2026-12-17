"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { Search } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface MDRequestRow {
  _id: string;
  requestId: string;
  employee?: { firstName: string; lastName: string; employeeId: string };
  department?: { name: string };
  product?: { name: string; unitOfMeasurement: string };
  quantity: number;
  status: string;
  createdAt: string;
}

export default function MDRequestsPage() {
  const [requests, setRequests] = useState<MDRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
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
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/requests?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setRequests(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const columns: LegacyColumnDef<MDRequestRow, unknown>[] = [
    { accessorKey: "requestId", header: "Request ID" },
    {
      id: "employee",
      header: "Employee",
      cell: ({ row }) =>
        `${row.original.employee?.firstName || ""} ${row.original.employee?.lastName || ""} (${row.original.employee?.employeeId || "—"})`,
    },
    {
      id: "department",
      header: "Department",
      cell: ({ row }) => row.original.department?.name || "—",
    },
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => row.original.product?.name || "—",
    },
    {
      id: "quantity",
      header: "Quantity",
      cell: ({ row }) =>
        `${row.original.quantity} ${row.original.product?.unitOfMeasurement || "pcs"}`,
    },
    {
      id: "createdAt",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.createdAt),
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
        title="All Employee Requests"
        description="Organization-wide product request tracking (view-only; approvals are handled by Admins)"
        readOnlyBadge
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by employee or request ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="purchase_in_progress">Purchase In Progress</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={requests}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </div>
  );
}
