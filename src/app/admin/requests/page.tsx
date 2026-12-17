"use client";

import React, { Suspense, useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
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
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { dispatchNotificationsUpdated } from "@/lib/notifications";
import { Search, CheckCircle2, XCircle, Eye, ShoppingCart } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface AdminRequestRow {
  _id: string;
  requestId: string;
  employee?: { firstName: string; lastName: string; employeeId: string };
  department?: { _id: string; name: string };
  product?: { _id: string; name: string; productCode: string; unitOfMeasurement: string };
  quantity: number;
  reason: string;
  internalRemarks?: string;
  rejectionReason?: string;
  status: string;
  createdAt: string;
  statusHistory?: { status: string; changedAt: string; remarks?: string }[];
}

function AdminRequestsContent() {
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusedRequestId = searchParams.get("request") || "";
  const autoOpenedFocusRef = useRef<string>("");

  const [requests, setRequests] = useState<AdminRequestRow[]>([]);
  const [departments, setDepartments] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [actionTarget, setActionTarget] = useState<{
    row: AdminRequestRow;
    nextStatus: string;
  } | null>(null);
  const [remarks, setRemarks] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<AdminRequestRow | null>(null);

  const clearFocusedParam = () => {
    if (focusedRequestId) {
      router.replace("/admin/requests", { scroll: false });
    }
  };

  const closeDetail = () => {
    setDetail(null);
    clearFocusedParam();
  };

  const openActionModal = (row: AdminRequestRow, nextStatus: string) => {
    setRemarks("");
    setRejectionReason("");
    setDetail(null);
    clearFocusedParam();
    setActionTarget({ row, nextStatus });
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(deptFilter ? { department: deptFilter } : {}),
      });
      const res = await fetch(`/api/requests?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        const list: AdminRequestRow[] = json.data || [];
        setRequests(list);
        setTotalPages(json.pagination?.totalPages || 1);
        setTotalItems(json.pagination?.total || 0);
        if (focusedRequestId && autoOpenedFocusRef.current !== focusedRequestId) {
          const hit = list.find((r) => r._id === focusedRequestId);
          if (hit) {
            autoOpenedFocusRef.current = focusedRequestId;
            setDetail(hit);
          } else {
            autoOpenedFocusRef.current = focusedRequestId;
            fetch(`/api/requests/${focusedRequestId}`)
              .then((r) => r.json())
              .then((d) => {
                if (d?.data) setDetail(d.data);
              })
              .catch(() => {});
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, deptFilter, focusedRequestId]);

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

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/requests/${actionTarget.row._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: actionTarget.nextStatus,
          internalRemarks: remarks || undefined,
          rejectionReason:
            actionTarget.nextStatus === "rejected" ? rejectionReason : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: json.error, variant: "destructive" });
      } else {
        toast({
          title: `Request ${actionTarget.row.requestId} ${actionTarget.nextStatus.replace(/_/g, " ")}`,
          variant: "success",
        });
        setActionTarget(null);
        setRemarks("");
        setRejectionReason("");
        dispatchNotificationsUpdated();
        void load();
      }
    } catch {
      toast({
        title: "Network error",
        description: "Unable to update request status",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const columns: LegacyColumnDef<AdminRequestRow, unknown>[] = [
    { accessorKey: "requestId", header: "Request ID" },
    {
      id: "employee",
      header: "Employee",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">
            {row.original.employee?.firstName} {row.original.employee?.lastName}
          </div>
          <div className="text-xs text-muted-foreground">
            {row.original.employee?.employeeId} · {row.original.department?.name || "—"}
          </div>
        </div>
      ),
    },
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs text-muted-foreground">
            Qty: {row.original.quantity} {row.original.product?.unitOfMeasurement || "pcs"}
          </div>
        </div>
      ),
    },
    {
      id: "createdAt",
      header: "Requested",
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const st = row.original.status;
        return (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="View Details"
              aria-label="View Details"
              onClick={() => setDetail(row.original)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {["submitted", "under_review"].includes(st) && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Approve"
                  aria-label={`Approve ${row.original.requestId}`}
                  onClick={() => openActionModal(row.original, "approved")}
                >
                  <CheckCircle2 className="h-4 w-4 text-success" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Reject"
                  aria-label={`Reject ${row.original.requestId}`}
                  onClick={() => openActionModal(row.original, "rejected")}
                >
                  <XCircle className="h-4 w-4 text-destructive" />
                </Button>
              </>
            )}
            {st === "approved" && (
              <Link href={`/admin/purchases?request=${row.original._id}`}>
                <Button size="sm" variant="outline" title="Initiate Purchase">
                  <ShoppingCart className="h-3.5 w-3.5 mr-1" /> Purchase
                </Button>
              </Link>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Product Requests"
        description="Review, approve, or reject employee resource requests and initiate procurement"
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by employee name, ID, or REQ ID..."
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
          <option value="under_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="purchase_in_progress">Purchase In Progress</option>
          <option value="received">Received</option>
          <option value="issued">Issued</option>
          <option value="completed">Completed</option>
        </select>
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
        data={requests}
        loading={loading}
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />

      {/* Approve / Reject Modal */}
      <Dialog open={Boolean(actionTarget)} onOpenChange={(o) => !o && setActionTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              {actionTarget?.nextStatus.replace(/_/g, " ")} Request {actionTarget?.row.requestId}
            </DialogTitle>
            <DialogDescription>
              {actionTarget?.row.employee?.firstName} {actionTarget?.row.employee?.lastName} requested{" "}
              {actionTarget?.row.quantity} × {actionTarget?.row.product?.name}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStatusUpdate} className="space-y-4">
            {actionTarget?.nextStatus === "rejected" && (
              <div className="space-y-1.5">
                <Label>Rejection Reason *</Label>
                <Textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Provide a clear reason for rejection..."
                  required
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Internal Remarks</Label>
              <Textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional admin notes..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActionTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={actionTarget?.nextStatus === "rejected" ? "destructive" : "default"}
                disabled={submitting}
              >
                {submitting ? "Updating..." : "Confirm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Details Modal */}
      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && closeDetail()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detail?.requestId}</DialogTitle>
            <DialogDescription>
              {detail?.employee?.firstName} {detail?.employee?.lastName} ({detail?.employee?.employeeId})
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">Product &amp; Quantity</span>
                <strong>
                  {detail.product?.name} — {detail.quantity} {detail.product?.unitOfMeasurement}
                </strong>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Reason</span>
                <p>{detail.reason}</p>
              </div>
              {detail.internalRemarks && (
                <div>
                  <span className="text-xs text-muted-foreground block">Internal Remarks</span>
                  <p>{detail.internalRemarks}</p>
                </div>
              )}
              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-1.5">
                  Status History
                </h4>
                <div className="space-y-1.5">
                  {(detail.statusHistory || []).map((h, idx) => (
                    <div key={idx} className="flex justify-between text-xs border-b pb-1">
                      <StatusBadge status={h.status} />
                      <span className="text-muted-foreground">
                        {formatDate(h.changedAt, "dd MMM yyyy HH:mm")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              {["submitted", "under_review"].includes(detail.status) && (
                <DialogFooter className="pt-3 border-t">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => openActionModal(detail, "rejected")}
                  >
                    <XCircle className="h-4 w-4 mr-1.5" /> Reject
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openActionModal(detail, "approved")}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1.5" /> Approve Request
                  </Button>
                </DialogFooter>
              )}
              {detail.status === "approved" && (
                <DialogFooter className="pt-3 border-t">
                  <Button type="button" asChild>
                    <Link href={`/admin/purchases?request=${detail._id}`}>
                      <ShoppingCart className="h-4 w-4 mr-1.5" /> Record Purchase
                    </Link>
                  </Button>
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AdminRequestsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading requests...</div>}>
      <AdminRequestsContent />
    </Suspense>
  );
}
