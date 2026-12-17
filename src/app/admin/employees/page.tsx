"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { CreateEmployeeDialog } from "@/components/users/create-employee-dialog";
import { formatDate } from "@/lib/utils";
import {
  UserPlus,
  Search,
  Edit,
  KeyRound,
  Power,
  Eye,
} from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface DepartmentOpt {
  _id: string;
  name: string;
  code: string;
}

interface EmployeeRow {
  _id: string;
  employeeId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  designation?: string;
  joiningDate?: string;
  isActive: boolean;
  role?: { _id: string; name: string };
  department?: { _id: string; name: string; code: string };
}

export default function AdminEmployeesPage() {
  const { toast } = useToast();
  const [users, setUsers] = useState<EmployeeRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmployeeRow | null>(null);
  const [resetTarget, setResetTarget] = useState<EmployeeRow | null>(null);
  const [statusTarget, setStatusTarget] = useState<EmployeeRow | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    user: EmployeeRow;
    requests: { _id: string; requestId: string; product?: { name: string }; quantity: number; status: string; createdAt: string }[];
    assignedAssets: { _id: string; assetId: string; serialNumber: string; product?: { name: string }; status: string }[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    department: "",
    designation: "",
    joiningDate: "",
  });

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        ...(search ? { search } : {}),
        ...(deptFilter ? { department: deptFilter } : {}),
      });
      const res = await fetch(`/api/users?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setUsers(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
      } else {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to load employees", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, toast]);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => r.json())
      .then((j) => setDepartments(j.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchEmployees();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchEmployees]);

  const openEdit = (row: EmployeeRow) => {
    setEditTarget(row);
    setEditForm({
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      phone: row.phone || "",
      department: row.department?._id || "",
      designation: row.designation || "",
      joiningDate: row.joiningDate ? row.joiningDate.slice(0, 10) : "",
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/users/${editTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Employee updated", variant: "success" });
        setEditTarget(null);
        fetchEmployees();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    setSubmitting(true);
    try {
      const next = !statusTarget.isActive;
      const res = await fetch(`/api/users/${statusTarget._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: next }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Failed", description: json.error, variant: "destructive" });
      } else {
        toast({
          title: next ? "Account activated" : "Account deactivated",
          variant: "success",
        });
        setStatusTarget(null);
        fetchEmployees();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/users/${resetTarget._id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Reset failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Password reset successfully", variant: "success" });
        setResetTarget(null);
        setNewPassword("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (row: EmployeeRow) => {
    try {
      const res = await fetch(`/api/users/${row._id}`);
      const json = await res.json();
      if (res.ok) {
        setDetailTarget(json.data);
      } else {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Unable to load details", variant: "destructive" });
    }
  };

  const columns: LegacyColumnDef<EmployeeRow, unknown>[] = [
    { accessorKey: "employeeId", header: "Employee ID" },
    {
      id: "name",
      header: "Full Name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-slate-900">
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
          {row.original.role?.name?.replace("_", " ") || "employee"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={row.original.isActive ? "active" : "inactive"} />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const isEmployee = row.original.role?.name === "employee";
        return (
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              title="View Details"
              onClick={() => openDetail(row.original)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {isEmployee && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Edit Profile"
                  onClick={() => openEdit(row.original)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Reset Password"
                  onClick={() => setResetTarget(row.original)}
                >
                  <KeyRound className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title={row.original.isActive ? "Deactivate" : "Activate"}
                  onClick={() => setStatusTarget(row.original)}
                >
                  <Power
                    className={`h-4 w-4 ${
                      row.original.isActive ? "text-success" : "text-destructive"
                    }`}
                  />
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Management"
        description="Create, update, activate/deactivate employee profiles and review request/asset history"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4 mr-2" /> Create Employee
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, ID, username or email..."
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

      <CreateEmployeeDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        departments={departments}
        onCreated={fetchEmployees}
        idPrefix="admin-emp"
      />

      {/* Edit Employee Dialog */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Employee Profile</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>First Name</Label>
                <Input
                  value={editForm.firstName}
                  onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Last Name</Label>
                <Input
                  value={editForm.lastName}
                  onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Department</Label>
                <select
                  value={editForm.department}
                  onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="">None</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Designation</Label>
                <Input
                  value={editForm.designation}
                  onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Joining Date</Label>
                <Input
                  type="date"
                  value={editForm.joiningDate}
                  onChange={(e) => setEditForm({ ...editForm, joiningDate: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Employee Password</DialogTitle>
            <DialogDescription>
              Set a new temporary password for {resetTarget?.firstName} {resetTarget?.lastName} ({resetTarget?.employeeId}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="r-pass">New Temporary Password</Label>
              <Input
                id="r-pass"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Resetting..." : "Reset Password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Confirmation */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(o) => !o && setStatusTarget(null)}
        title={statusTarget?.isActive ? "Deactivate Employee Account" : "Activate Employee Account"}
        description={`Are you sure you want to ${
          statusTarget?.isActive ? "deactivate" : "activate"
        } ${statusTarget?.firstName} ${statusTarget?.lastName} (${statusTarget?.employeeId})?`}
        confirmLabel={statusTarget?.isActive ? "Deactivate" : "Activate"}
        variant={statusTarget?.isActive ? "destructive" : "default"}
        loading={submitting}
        onConfirm={handleToggleStatus}
      />

      {/* Detail Modal */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailTarget?.user.firstName} {detailTarget?.user.lastName} ({detailTarget?.user.employeeId})
            </DialogTitle>
            <DialogDescription>
              {detailTarget?.user.email} · {detailTarget?.user.department?.name || "No department"}
            </DialogDescription>
          </DialogHeader>
          {detailTarget && (
            <div className="space-y-5">
              <div>
                <h4 className="text-sm font-semibold mb-2">Assigned Assets ({detailTarget.assignedAssets.length})</h4>
                {detailTarget.assignedAssets.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No assets assigned.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detailTarget.assignedAssets.map((a) => (
                      <div key={a._id} className="flex items-center justify-between text-xs border rounded p-2">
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
                <h4 className="text-sm font-semibold mb-2">Recent Request History ({detailTarget.requests.length})</h4>
                {detailTarget.requests.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No requests submitted.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detailTarget.requests.map((r) => (
                      <div key={r._id} className="flex items-center justify-between text-xs border rounded p-2">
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
