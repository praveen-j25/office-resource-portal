import argon2 from "argon2";
import dbConnect from "@/lib/db/mongodb";
import { User, Role, Department, Request, Asset } from "@/models";
import { validatePasswordStrength } from "@/lib/security";
import { recordAuditLog } from "./audit.service";
import { notifyRoleUsers } from "@/lib/realtime/ably";
import { createEmployeeSchema, updateEmployeeSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function listUsers(params: {
  page?: number;
  limit?: number;
  search?: string;
  department?: string;
  role?: string;
  isActive?: string | null;
}) {
  await dbConnect();
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const query: Record<string, unknown> = {};

  if (params.search) {
    const regex = { $regex: params.search.trim(), $options: "i" };
    query.$or = [
      { firstName: regex },
      { lastName: regex },
      { email: regex },
      { username: regex },
      { employeeId: regex },
    ];
  }
  if (params.department) query.department = params.department;
  if (params.isActive === "true") query.isActive = true;
  if (params.isActive === "false") query.isActive = false;

  if (params.role) {
    const roleDoc = await Role.findOne({
      name: params.role as "super_admin" | "admin" | "employee",
    }).lean();
    if (roleDoc) query.role = roleDoc._id;
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .populate("role", "name description")
      .populate("department", "name code")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean(),
    User.countDocuments(query),
  ]);

  return {
    data: users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createEmployeeUser(
  input: z.infer<typeof createEmployeeSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();

  // Enforce: Only Admins can create Employee accounts (Super Admin / MD is strictly read-only)
  if (actor.role !== "admin") {
    throw new ServiceError(
      "Only Admins can create Employee accounts.",
      403,
    );
  }
  if (input.role && input.role !== "employee") {
    throw new ServiceError(
      "Admins can only create Employee accounts. Admin and Super Admin accounts cannot be created here.",
      403,
    );
  }

  const strength = validatePasswordStrength(input.password);
  if (!strength.valid) {
    throw new ServiceError(strength.errors.join(". "), 400);
  }

  const existing = await User.findOne({
    $or: [
      { employeeId: input.employeeId.toUpperCase() },
      { username: input.username.toLowerCase() },
      { email: input.email.toLowerCase() },
    ],
  }).lean();

  if (existing) {
    throw new ServiceError(
      "Duplicate employee ID, username, or email already exists",
      409,
    );
  }

  const employeeRole = await Role.findOne({ name: "employee" }).lean();
  if (!employeeRole) {
    throw new ServiceError("Employee role is not initialized", 500);
  }

  if (input.department) {
    const dept = await Department.findById(input.department).lean();
    if (!dept) throw new ServiceError("Invalid department", 400);
  }

  const hashedPassword = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  const user = await User.create({
    employeeId: input.employeeId.toUpperCase(),
    username: input.username.toLowerCase(),
    email: input.email.toLowerCase(),
    password: hashedPassword,
    role: employeeRole._id,
    department: input.department || undefined,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone || undefined,
    designation: input.designation || undefined,
    joiningDate: input.joiningDate ? new Date(input.joiningDate) : new Date(),
    isActive: input.isActive ?? true,
    mustChangePassword: true,
    createdBy: actor.id,
  });

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "EMPLOYEE_CREATED",
    module: "users",
    recordId: user._id.toString(),
    recordModel: "User",
    ipAddress: actor.ipAddress,
    newValue: {
      employeeId: user.employeeId,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  });

  await notifyRoleUsers("super_admin", {
    type: "employee_created",
    title: "New Employee Created",
    message: `${user.firstName} ${user.lastName} (${user.employeeId}) has been added.`,
    data: { userId: user._id.toString(), employeeId: user.employeeId },
    dashboardEvent: "employee_created",
  });

  const populated = await User.findById(user._id)
    .populate("role", "name description")
    .populate("department", "name code")
    .lean();

  return populated;
}

export async function getUserDetail(userId: string) {
  await dbConnect();
  const user = await User.findById(userId)
    .populate("role", "name description")
    .populate("department", "name code")
    .lean();

  if (!user) throw new ServiceError("User not found", 404);

  const [requests, assignedAssets] = await Promise.all([
    Request.find({ employee: user._id })
      .populate("product", "name productCode")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    Asset.find({ assignedEmployee: user._id })
      .populate("product", "name productCode")
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  return { user, requests, assignedAssets };
}

export async function updateEmployeeUser(
  targetUserId: string,
  input: z.infer<typeof updateEmployeeSchema>,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const target = await User.findById(targetUserId).populate("role", "name");
  if (!target) throw new ServiceError("User not found", 404);

  const targetRole = (target.role as unknown as { name?: string })?.name;
  if (targetRole !== "employee") {
    throw new ServiceError(
      "Admins cannot modify Admin or Super Admin (MD) accounts",
      403,
    );
  }

  if (input.email && input.email.toLowerCase() !== target.email) {
    const dup = await User.findOne({
      email: input.email.toLowerCase(),
      _id: { $ne: target._id },
    }).lean();
    if (dup) throw new ServiceError("Email already in use", 409);
  }

  const prev = {
    firstName: target.firstName,
    lastName: target.lastName,
    email: target.email,
    phone: target.phone,
    department: target.department?.toString(),
    designation: target.designation,
  };

  if (input.firstName !== undefined) target.firstName = input.firstName;
  if (input.lastName !== undefined) target.lastName = input.lastName;
  if (input.email !== undefined) target.email = input.email.toLowerCase();
  if (input.phone !== undefined) target.phone = input.phone || undefined;
  if (input.department !== undefined) {
    target.department = input.department
      ? (input.department as unknown as typeof target.department)
      : undefined;
  }
  if (input.designation !== undefined) {
    target.designation = input.designation || undefined;
  }
  if (input.joiningDate !== undefined) {
    target.joiningDate = input.joiningDate ? new Date(input.joiningDate) : undefined;
  }

  await target.save();

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "EMPLOYEE_UPDATED",
    module: "users",
    recordId: target._id.toString(),
    recordModel: "User",
    ipAddress: actor.ipAddress,
    previousValue: prev,
    newValue: {
      firstName: target.firstName,
      lastName: target.lastName,
      email: target.email,
      phone: target.phone,
      department: target.department?.toString(),
      designation: target.designation,
    },
  });

  return await User.findById(target._id)
    .populate("role", "name description")
    .populate("department", "name code")
    .lean();
}

export async function toggleEmployeeStatus(
  targetUserId: string,
  isActive: boolean,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const target = await User.findById(targetUserId).populate("role", "name");
  if (!target) throw new ServiceError("User not found", 404);

  const targetRole = (target.role as unknown as { name?: string })?.name;
  if (targetRole !== "employee") {
    throw new ServiceError(
      "Admins cannot activate or deactivate Admin or Super Admin accounts",
      403,
    );
  }

  const prevStatus = target.isActive;
  target.isActive = isActive;
  await target.save();

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: isActive ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED",
    module: "users",
    recordId: target._id.toString(),
    recordModel: "User",
    ipAddress: actor.ipAddress,
    previousValue: { isActive: prevStatus },
    newValue: { isActive },
  });

  return target.toJSON();
}

export async function adminResetEmployeePassword(
  targetUserId: string,
  newPassword: string,
  actor: { id: string; role: string; ipAddress?: string },
) {
  await dbConnect();
  const target = await User.findById(targetUserId).populate("role", "name");
  if (!target) throw new ServiceError("User not found", 404);

  const targetRole = (target.role as unknown as { name?: string })?.name;
  if (targetRole !== "employee") {
    throw new ServiceError(
      "Admins cannot reset Admin or Super Admin passwords",
      403,
    );
  }

  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) {
    throw new ServiceError(strength.errors.join(". "), 400);
  }

  const hashedPassword = await argon2.hash(newPassword, {
    type: argon2.argon2id,
  });

  await User.findByIdAndUpdate(target._id, {
    $set: {
      password: hashedPassword,
      mustChangePassword: true,
      loginAttempts: 0,
    },
    $unset: { lockoutUntil: 1 },
  });

  await recordAuditLog({
    userId: actor.id,
    userRole: actor.role,
    action: "EMPLOYEE_PASSWORD_RESET",
    module: "users",
    recordId: target._id.toString(),
    recordModel: "User",
    ipAddress: actor.ipAddress,
    newValue: { employeeId: target.employeeId, resetByAdmin: true },
  });

  return { employeeId: target.employeeId, username: target.username };
}
