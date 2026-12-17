import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import { Request, Product, User, Approval } from "@/models";
import type { RequestStatus } from "@/models/Request";
import { generateCode } from "@/lib/utils";
import { recordAuditLog } from "./audit.service";
import { ServiceError } from "./user.service";
import { notifyRoleUsers, sendNotification } from "@/lib/realtime/ably";
import {
  createRequestSchema,
  updateRequestStatusSchema,
} from "@/lib/validations/schemas";
import type { z } from "zod";
import type { UserRole } from "@/lib/permissions/rbac";

export async function listRequests(
  params: {
    page?: number;
    limit?: number;
    status?: string;
    department?: string;
    product?: string;
    search?: string;
    from?: string;
    to?: string;
  },
  viewer: { id: string; role: UserRole },
) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};

  // Employees can strictly see only their own requests
  if (viewer.role === "employee") {
    query.employee = viewer.id;
  }

  if (params.status) query.status = params.status;
  if (params.department) query.department = params.department;
  if (params.product) query.product = params.product;

  if (params.from || params.to) {
    const dateRange: Record<string, Date> = {};
    if (params.from) dateRange.$gte = new Date(params.from);
    if (params.to) {
      const end = new Date(params.to);
      end.setHours(23, 59, 59, 999);
      dateRange.$lte = end;
    }
    query.createdAt = dateRange;
  }

  if (params.search && viewer.role !== "employee") {
    const regex = { $regex: params.search.trim(), $options: "i" };
    const matchedUsers = await User.find({
      $or: [
        { firstName: regex },
        { lastName: regex },
        { employeeId: regex },
        { email: regex },
      ],
    })
      .select("_id")
      .lean();
    query.$or = [
      { requestId: regex },
      { employee: { $in: matchedUsers.map((u) => u._id) } },
    ];
  } else if (params.search) {
    const regex = { $regex: params.search.trim(), $options: "i" };
    query.$or = [{ requestId: regex }, { reason: regex }];
  }

  const [requests, total] = await Promise.all([
    Request.find(query)
      .populate("employee", "firstName lastName employeeId email")
      .populate("department", "name code")
      .populate("product", "name productCode unitOfMeasurement trackingType")
      .populate("approvedBy", "firstName lastName")
      .populate("rejectedBy", "firstName lastName")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean(),
    Request.countDocuments(query),
  ]);

  return {
    data: requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createProductRequest(
  input: z.infer<typeof createRequestSchema>,
  actor: { id: string; role: UserRole; ipAddress?: string },
) {
  if (actor.role !== "employee") {
    throw new ServiceError("Only employees can submit product requests", 403);
  }

  await dbConnect();
  const [product, employee] = await Promise.all([
    Product.findById(input.product).lean(),
    User.findById(actor.id).select("firstName lastName employeeId department").lean(),
  ]);

  if (!product || !product.isActive) {
    throw new ServiceError("Selected product is not available", 404);
  }
  if (!employee) {
    throw new ServiceError("Employee record not found", 404);
  }

  const request = await Request.create({
    requestId: generateCode("REQ"),
    employee: actor.id,
    department: employee.department,
    product: product._id,
    quantity: input.quantity,
    requiredDate: input.requiredDate ? new Date(input.requiredDate) : undefined,
    reason: input.reason,
    remarks: input.remarks,
    attachment: input.attachment,
    status: "submitted",
    statusHistory: [
      {
        status: "submitted",
        changedBy: actor.id,
        changedAt: new Date(),
        remarks: "Request submitted",
      },
    ],
  });

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "REQUEST_SUBMITTED",
    module: "requests",
    recordId: request._id.toString(),
    recordModel: "Request",
    ipAddress: actor.ipAddress,
    newValue: {
      requestId: request.requestId,
      product: product.name,
      quantity: request.quantity,
    },
  });

  await Promise.all([
    notifyRoleUsers("admin", {
      type: "request_submitted",
      title: "New Employee Product Request",
      message: `${employee.firstName} ${employee.lastName} requested ${request.quantity} × ${product.name}`,
      data: { requestId: request._id.toString(), code: request.requestId },
      dashboardEvent: "request_submitted",
    }),
    notifyRoleUsers("super_admin", {
      type: "request_submitted",
      title: "New Product Request",
      message: `${employee.firstName} ${employee.lastName} requested ${request.quantity} × ${product.name}`,
      data: { requestId: request._id.toString(), code: request.requestId },
      dashboardEvent: "request_submitted",
    }),
  ]);

  return await Request.findById(request._id)
    .populate("employee", "firstName lastName employeeId email")
    .populate("department", "name code")
    .populate("product", "name productCode unitOfMeasurement")
    .lean();
}

export async function getRequestById(
  id: string,
  viewer: { id: string; role: UserRole },
) {
  await dbConnect();
  const request = await Request.findById(id)
    .populate("employee", "firstName lastName employeeId email")
    .populate("department", "name code")
    .populate("product", "name productCode unitOfMeasurement trackingType")
    .populate("approvedBy", "firstName lastName employeeId")
    .populate("rejectedBy", "firstName lastName employeeId")
    .populate("statusHistory.changedBy", "firstName lastName employeeId")
    .lean();

  if (!request) {
    throw new ServiceError("Request not found", 404);
  }

  if (
    viewer.role === "employee" &&
    String((request.employee as unknown as { _id: unknown })._id) !== viewer.id
  ) {
    throw new ServiceError("Access denied: you can only view your own requests", 403);
  }

  return request;
}

export async function updateRequestStatus(
  id: string,
  input: z.infer<typeof updateRequestStatusSchema>,
  actor: { id: string; role: UserRole; ipAddress?: string },
) {
  await dbConnect();
  const request = await Request.findById(id).populate("product", "name");
  if (!request) {
    throw new ServiceError("Request not found", 404);
  }

  const prevStatus = request.status;

  // Employees can only cancel their own submitted/under_review requests
  if (actor.role === "employee") {
    if (request.employee.toString() !== actor.id) {
      throw new ServiceError("Access denied: not your request", 403);
    }
    if (input.status !== "cancelled") {
      throw new ServiceError("Employees cannot approve or process requests", 403);
    }
    if (!["submitted", "under_review"].includes(prevStatus)) {
      throw new ServiceError(
        `Cannot cancel request in '${prevStatus}' status`,
        400,
      );
    }
  } else if (actor.role !== "admin") {
    throw new ServiceError("Forbidden", 403);
  }

  // Prevent self-approval
  if (
    request.employee.toString() === actor.id &&
    input.status !== "cancelled"
  ) {
    throw new ServiceError("Users cannot approve or process their own request", 403);
  }

  if (input.status === "rejected" && !input.rejectionReason?.trim()) {
    throw new ServiceError("Rejection reason is required", 400);
  }

  request.status = input.status as RequestStatus;
  if (input.status === "approved") {
    request.approvedBy = actor.id as unknown as typeof request.approvedBy;
  }
  if (input.status === "rejected") {
    request.rejectedBy = actor.id as unknown as typeof request.rejectedBy;
    request.rejectionReason = input.rejectionReason;
  }
  if (input.internalRemarks) {
    request.internalRemarks = input.internalRemarks;
  }

  request.statusHistory.push({
    status: input.status as RequestStatus,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedAt: new Date(),
    remarks: input.rejectionReason || input.internalRemarks,
  });

  await request.save();

  if (["under_review", "approved", "rejected"].includes(input.status)) {
    await Approval.create({
      approvalId: generateCode("APR"),
      request: request._id,
      action: input.status as "under_review" | "approved" | "rejected",
      performedBy: actor.id,
      previousStatus: prevStatus,
      newStatus: input.status,
      reason: input.rejectionReason,
      internalRemarks: input.internalRemarks,
    });
  }

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: `REQUEST_${input.status.toUpperCase()}`,
    module: "requests",
    recordId: request._id.toString(),
    recordModel: "Request",
    ipAddress: actor.ipAddress,
    previousValue: { status: prevStatus },
    newValue: {
      status: input.status,
      rejectionReason: input.rejectionReason,
      internalRemarks: input.internalRemarks,
    },
  });

  const productName =
    (request.product as unknown as { name?: string })?.name || "Requested item";

  // Notify employee
  await sendNotification({
    recipient: request.employee,
    recipientRole: "employee",
    type:
      input.status === "approved"
        ? "request_approved"
        : input.status === "rejected"
          ? "request_rejected"
          : "request_updated",
    title: `Request ${request.requestId} ${input.status.replace(/_/g, " ")}`,
    message:
      input.status === "rejected"
        ? `Your request for ${productName} was rejected: ${input.rejectionReason}`
        : `Your request for ${productName} is now ${input.status.replace(/_/g, " ")}.`,
    data: { requestId: request._id.toString(), status: input.status },
  });

  // Notify MDs on live dashboard
  await notifyRoleUsers("super_admin", {
    type:
      input.status === "approved"
        ? "request_approved"
        : input.status === "rejected"
          ? "request_rejected"
          : "request_updated",
    title: `Request ${request.requestId} ${input.status.replace(/_/g, " ")}`,
    message: `Request for ${productName} (${request.quantity}) changed from ${prevStatus} to ${input.status}.`,
    data: { requestId: request._id.toString(), status: input.status },
    dashboardEvent: `request_${input.status}`,
  });

  return await getRequestById(request._id.toString(), actor);
}
