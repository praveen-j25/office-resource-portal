import React from "react";
import { Badge } from "@/components/ui/badge";

const STATUS_MAP: Record<
  string,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "success" | "warning" | "outline";
  }
> = {
  submitted: { label: "Submitted", variant: "secondary" },
  under_review: { label: "Under Review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "destructive" },
  purchase_pending: { label: "Purchase Pending", variant: "warning" },
  purchase_in_progress: { label: "Purchase In Progress", variant: "default" },
  received: { label: "Received", variant: "success" },
  ready_for_issue: { label: "Ready for Issue", variant: "default" },
  issued: { label: "Issued", variant: "success" },
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "outline" },
  draft: { label: "Draft", variant: "outline" },
  ordered: { label: "Ordered", variant: "default" },
  partially_received: { label: "Partially Received", variant: "warning" },
  pending: { label: "Pending", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  partially_paid: { label: "Partially Paid", variant: "warning" },
  partial: { label: "Partial", variant: "warning" },
  overdue: { label: "Overdue", variant: "destructive" },
  failed: { label: "Failed", variant: "destructive" },
  active: { label: "Active", variant: "success" },
  inactive: { label: "Inactive", variant: "outline" },
  available: { label: "Available", variant: "success" },
  assigned: { label: "Assigned", variant: "default" },
  expiring_soon: { label: "Expiring Soon", variant: "warning" },
  expired: { label: "Expired", variant: "destructive" },
  under_repair: { label: "Under Repair", variant: "warning" },
  replaced: { label: "Replaced", variant: "secondary" },
  retired: { label: "Retired", variant: "outline" },
};

export function StatusBadge({ status }: { status?: string | null }) {
  const key = (status || "").toLowerCase();
  const cfg = STATUS_MAP[key] || {
    label: status || "Unknown",
    variant: "secondary" as const,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
