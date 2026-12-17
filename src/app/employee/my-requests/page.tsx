"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/common/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { PlusCircle, Eye, XCircle } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";

interface RequestRow {
  _id: string;
  requestId: string;
  product?: { name: string; productCode: string; unitOfMeasurement: string };
  quantity: number;
  reason: string;
  rejectionReason?: string;
  status: string;
  createdAt: string;
  requiredDate?: string;
  statusHistory?: { status: string; changedAt: string; remarks?: string }[];
}

export default function EmployeeMyRequestsPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [detail, setDetail] = useState<RequestRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RequestRow | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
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
  }, [page, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/requests/${cancelTarget._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Request cancelled", variant: "success" });
        setCancelTarget(null);
        load();
      }
    } finally {
      setCancelling(false);
    }
  };

  const columns: LegacyColumnDef<RequestRow, unknown>[] = [
    { accessorKey: "requestId", header: "Request ID" },
    {
      id: "product",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.product?.name || "—"}</div>
          <div className="text-xs text-muted-foreground">{row.original.product?.productCode}</div>
        </div>
      ),
    },
    {
      id: "quantity",
      header: "Qty",
      cell: ({ row }) =>
        `${row.original.quantity} ${row.original.product?.unitOfMeasurement || "pcs"}`,
    },
    {
      id: "createdAt",
      header: "Requested On",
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
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => setDetail(row.original)}>
            <Eye className="h-4 w-4" />
          </Button>
          {["submitted", "under_review"].includes(row.original.status) && (
            <Button
              size="icon"
              variant="ghost"
              title="Cancel Request"
              onClick={() => setCancelTarget(row.original)}
            >
              <XCircle className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Product Requests"
        description="Track the approval, procurement, and fulfillment status of your requests"
        actions={
          <Link href="/employee/new-request">
            <Button>
              <PlusCircle className="h-4 w-4 mr-2" /> New Request
            </Button>
          </Link>
        }
      />

      <div className="flex gap-3">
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
          <option value="issued">Issued</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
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

      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detail?.requestId}</DialogTitle>
            <DialogDescription>
              {detail?.product?.name} × {detail?.quantity}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">Reason</span>
                <p>{detail.reason}</p>
              </div>
              {detail.rejectionReason && (
                <div className="rounded-md bg-red-50 border border-red-200 p-3 text-destructive text-xs">
                  <strong>Rejection Reason:</strong> {detail.rejectionReason}
                </div>
              )}
              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                  Status Timeline
                </h4>
                <div className="space-y-2">
                  {(detail.statusHistory || []).map((h, i) => (
                    <div key={i} className="flex items-center justify-between border-b pb-1.5 text-xs">
                      <div>
                        <StatusBadge status={h.status} />
                        {h.remarks && <span className="ml-2 text-muted-foreground">{h.remarks}</span>}
                      </div>
                      <span className="text-muted-foreground">{formatDate(h.changedAt, "dd MMM yyyy HH:mm")}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        title="Cancel Request"
        description={`Cancel request ${cancelTarget?.requestId} for ${cancelTarget?.product?.name}?`}
        confirmLabel="Cancel Request"
        variant="destructive"
        loading={cancelling}
        onConfirm={handleCancel}
      />
    </div>
  );
}
