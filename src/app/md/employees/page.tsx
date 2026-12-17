"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import { Search, Eye } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface UserRow {
  _id: string;
  employeeId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  designation?: string;
  isActive: boolean;
  role?: { name: string };
  department?: { _id: string; name: string };
}

export default function MDEmployeesPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [departments, setDepartments] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [detail, setDetail] = useState<{
    user: UserRow;
    requests: { _id: string; requestId: string; product?: { name: string }; quantity: number; status: string; createdAt: string }[];
    assignedAssets: { _id: string; assetId: string; serialNumber: string; product?: { name: string }; status: string }[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        ...(search ? { search } : {}),
        ...(deptFilter ? { department: deptFilter } : {}),
        ...(roleFilter ? { role: roleFilter } : {}),
      });
      const res = await fetch(`/api/users?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setUsers(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, roleFilter]);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => r.json())
      .then((j) => setDepartments(j.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const viewDetail = async (id: string) => {
    const res = await fetch(`/api/users/${id}`);
    const json = await res.json();
    if (res.ok) setDetail(json.data);
  };

  const columns: LegacyColumnDef<UserRow, unknown>[] = [
    { accessorKey: "employeeId", header: "Employee ID" },
    {
      id: "name",
      header: "Name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            {row.original.firstName} {row.original.lastName}
          </div>
          <div className="text-xs text-muted-foreground">@{row.original.username}</div>
        </div>
      ),
    },
    { accessorKey: "email", header: "Email" },
    {
      id: "department",
      header: "Department",
      cell: ({ row }) => row.original.department?.name || "—",
    },
    {
      accessorKey: "designation",
      header: "Designation",
      cell: ({ row }) => row.original.designation || "—",
    },
    {
      id: "role",
      header: "Role",
      cell: ({ row }) => (
        <span className="capitalize text-xs font-medium px-2 py-0.5 rounded bg-slate-100">
          {row.original.role?.name?.replace("_", " ") || "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? "active" : "inactive"} />,
    },
    {
      id: "view",
      header: "View",
      cell: ({ row }) => (
        <Button size="icon" variant="ghost" onClick={() => viewDetail(row.original._id)}>
          <Eye className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees &amp; Administrators"
        description="Organization-wide read-only personnel directory. View all Employees, Administrators, request histories, and assigned assets."
        readOnlyBadge
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, ID, email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="">All Roles</option>
          <option value="super_admin">Managing Director</option>
          <option value="admin">Admin</option>
          <option value="employee">Employee</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={users}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detail?.user.firstName} {detail?.user.lastName} ({detail?.user.employeeId})
            </DialogTitle>
            <DialogDescription>
              {detail?.user.email} · {detail?.user.department?.name || "No department"}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold mb-2">
                  Assigned Assets ({detail.assignedAssets.length})
                </h4>
                {detail.assignedAssets.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No assigned assets.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.assignedAssets.map((a) => (
                      <div key={a._id} className="flex justify-between text-xs border rounded p-2">
                        <span>
                          <strong>{a.assetId}</strong> — {a.product?.name} (SN: {a.serialNumber})
                        </span>
                        <StatusBadge status={a.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="text-sm font-semibold mb-2">
                  Request History ({detail.requests.length})
                </h4>
                {detail.requests.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No requests submitted.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.requests.map((r) => (
                      <div key={r._id} className="flex justify-between text-xs border rounded p-2">
                        <span>
                          <strong>{r.requestId}</strong> — {r.product?.name} (Qty: {r.quantity}) · {formatDate(r.createdAt)}
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
