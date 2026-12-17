"use client";

import React, { useState } from "react";
import { Check, Copy, Eye, EyeOff, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export interface DepartmentOption {
  _id: string;
  name: string;
  code?: string;
}

interface CreateEmployeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: DepartmentOption[];
  onCreated: () => void;
  idPrefix?: string;
}

interface CreatedSlip {
  employeeId: string;
  username: string;
  email: string;
  fullName: string;
  temporaryPassword: string;
}

function generateStrongTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*!";
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(symbols),
    pick(symbols),
  ];
  while (chars.length < 12) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const initialForm = () => ({
  employeeId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  department: "",
  designation: "",
  username: "",
  password: "",
  joiningDate: new Date().toISOString().slice(0, 10),
  isActive: true,
});

export function CreateEmployeeDialog({
  open,
  onOpenChange,
  departments,
  onCreated,
  idPrefix = "emp",
}: CreateEmployeeDialogProps) {
  const { toast } = useToast();
  const [form, setForm] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdSlip, setCreatedSlip] = useState<CreatedSlip | null>(null);
  const [copied, setCopied] = useState(false);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCreatedSlip(null);
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, role: "employee" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          title: "Create failed",
          description: json.error || "Unable to create employee profile",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Employee created",
          description: `${form.firstName} ${form.lastName} added successfully`,
          variant: "success",
        });
        setCreatedSlip({
          employeeId: form.employeeId.toUpperCase(),
          username: form.username.toLowerCase(),
          email: form.email.toLowerCase(),
          fullName: `${form.firstName} ${form.lastName}`.trim(),
          temporaryPassword: form.password,
        });
        setForm(initialForm());
        onCreated();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const copyCredentials = async () => {
    if (!createdSlip) return;
    const loginUrl =
      typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
    const text = [
      `Office Resource Portal - Employee Account`,
      `Name: ${createdSlip.fullName} (${createdSlip.employeeId})`,
      `Login URL: ${loginUrl}`,
      `Username: ${createdSlip.username}`,
      `Email: ${createdSlip.email}`,
      `Temporary Password: ${createdSlip.temporaryPassword}`,
      `(Please change your temporary password after first login.)`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Copy manually from slip", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        {createdSlip ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-700">
                <ShieldCheck className="h-5 w-5" /> Employee Account Ready
              </DialogTitle>
              <DialogDescription>
                Share these onboarding credentials securely with {createdSlip.fullName}. They will be prompted to set a personal password after signing in.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border bg-slate-50 p-4 space-y-2 text-xs font-mono">
              <div>
                <span className="text-muted-foreground">Employee ID:</span>{" "}
                <strong>{createdSlip.employeeId}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Username:</span>{" "}
                <strong>{createdSlip.username}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Email:</span>{" "}
                <strong>{createdSlip.email}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Temp Password:</span>{" "}
                <strong>{createdSlip.temporaryPassword}</strong>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={copyCredentials}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 mr-1.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-1.5" /> Copy Login Details
                  </>
                )}
              </Button>
              <Button type="button" onClick={() => handleClose(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Create Employee Profile</DialogTitle>
              <DialogDescription>
                Create an Employee account. Passwords require 8+ chars with uppercase, lowercase, number, and symbol.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-empId`}>Employee ID *</Label>
                  <Input
                    id={`${idPrefix}-empId`}
                    placeholder="EMP-038"
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-username`}>Username *</Label>
                  <Input
                    id={`${idPrefix}-username`}
                    placeholder="emp38"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-first`}>First Name *</Label>
                  <Input
                    id={`${idPrefix}-first`}
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-last`}>Last Name *</Label>
                  <Input
                    id={`${idPrefix}-last`}
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-email`}>Email *</Label>
                  <Input
                    id={`${idPrefix}-email`}
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-phone`}>Phone</Label>
                  <Input
                    id={`${idPrefix}-phone`}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-dept`}>Department</Label>
                  <select
                    id={`${idPrefix}-dept`}
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-card px-3 text-sm"
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-desig`}>Designation</Label>
                  <Input
                    id={`${idPrefix}-desig`}
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={`${idPrefix}-pass`}>Temporary Password *</Label>
                    <button
                      type="button"
                      onClick={() => {
                        setForm({ ...form, password: generateStrongTempPassword() });
                        setShowPassword(true);
                      }}
                      className="inline-flex items-center text-[11px] font-medium text-primary hover:underline"
                    >
                      <RefreshCw className="h-3 w-3 mr-1" /> Generate
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id={`${idPrefix}-pass`}
                      type={showPassword ? "text" : "password"}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="pr-9"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${idPrefix}-join`}>Joining Date</Label>
                  <Input
                    id={`${idPrefix}-join`}
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Creating..." : "Create Employee"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
