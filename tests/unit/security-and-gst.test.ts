import { describe, it, expect } from "vitest";
import { calculateGstTotalsPaise } from "@/services/purchase.service";
import { hasPermission } from "@/lib/permissions/rbac";
import { isValidGSTIN } from "@/lib/utils";
import {
  validatePasswordStrength,
  sanitizeInput,
} from "@/lib/security";

describe("GST & Financial Paise Calculations", () => {
  it("computes CGST + SGST accurately in integer paise without float drift", () => {
    const res = calculateGstTotalsPaise({
      quantity: 3,
      unitPriceRupees: 1000.33,
      discountRupees: 0.99,
      gstType: "cgst_sgst",
      gstRate: 18,
      otherChargesRupees: 50,
    });

    // 3 * 100033 = 300099 - 99 = 300000 paise (₹3000.00)
    expect(res.taxableAmount).toBe(300000);
    // 18% of 300000 = 54000 paise -> 27000 CGST + 27000 SGST
    expect(res.cgstAmount).toBe(27000);
    expect(res.sgstAmount).toBe(27000);
    expect(res.igstAmount).toBe(0);
    expect(res.otherCharges).toBe(5000);
    expect(res.grandTotal).toBe(359000);
  });

  it("computes IGST accurately for configurable rates", () => {
    const res = calculateGstTotalsPaise({
      quantity: 2,
      unitPriceRupees: 500,
      discountRupees: 0,
      gstType: "igst",
      gstRate: 12,
      otherChargesRupees: 0,
    });

    expect(res.taxableAmount).toBe(100000);
    expect(res.cgstAmount).toBe(0);
    expect(res.sgstAmount).toBe(0);
    expect(res.igstAmount).toBe(12000);
    expect(res.grandTotal).toBe(112000);
  });
});

describe("Indian GSTIN Format Validation", () => {
  it("validates valid GSTIN format and rejects malformed ones", () => {
    expect(isValidGSTIN("29ABCDE1234F1Z5")).toBe(true);
    expect(isValidGSTIN("27AABCU9603R1ZM")).toBe(true);
    expect(isValidGSTIN("INVALID123")).toBe(false);
    expect(isValidGSTIN("29ABCDE1234F1A5")).toBe(false);
  });
});

describe("Security Helpers", () => {
  it("validates strong passwords and rejects weak ones", () => {
    expect(validatePasswordStrength("Weak1").valid).toBe(false);
    expect(validatePasswordStrength("noupper123!").valid).toBe(false);
    expect(validatePasswordStrength("StrongPass#2026").valid).toBe(true);
  });

  it("sanitizes angle brackets and control characters", () => {
    expect(sanitizeInput(" <script>alert(1)</script>\n ")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
  });
});

describe("RBAC & PBAC Permission Matrix", () => {
  it("enforces strict read-only permissions for Super Admin (MD)", () => {
    expect(hasPermission("super_admin", "read", "dashboard")).toBe(true);
    expect(hasPermission("super_admin", "read", "purchases")).toBe(true);
    expect(hasPermission("super_admin", "read", "audit_logs")).toBe(true);
    expect(hasPermission("super_admin", "download", "reports")).toBe(true);
    expect(hasPermission("super_admin", "download", "invoices")).toBe(true);

    expect(hasPermission("super_admin", "create", "users")).toBe(false);
    expect(hasPermission("super_admin", "update", "users")).toBe(false);
    expect(hasPermission("super_admin", "approve", "requests")).toBe(false);
    expect(hasPermission("super_admin", "create", "purchases")).toBe(false);
    expect(hasPermission("super_admin", "update", "inventory")).toBe(false);
    expect(hasPermission("super_admin", "delete", "products")).toBe(false);
    expect(hasPermission("super_admin", "update", "settings")).toBe(false);
  });

  it("enforces operational permissions for Admin without destructive financial deletes", () => {
    expect(hasPermission("admin", "create", "users")).toBe(true);
    expect(hasPermission("admin", "approve", "requests")).toBe(true);
    expect(hasPermission("admin", "create", "purchases")).toBe(true);
    expect(hasPermission("admin", "update", "inventory")).toBe(true);
    expect(hasPermission("admin", "issue", "inventory")).toBe(true);
    expect(hasPermission("admin", "download", "reports")).toBe(true);

    expect(hasPermission("admin", "delete", "purchases")).toBe(false);
    expect(hasPermission("admin", "delete", "invoices")).toBe(false);
    expect(hasPermission("admin", "delete", "audit_logs")).toBe(false);
  });

  it("restricts Employees away from financial, user management, and admin modules", () => {
    expect(hasPermission("employee", "read", "products")).toBe(true);
    expect(hasPermission("employee", "create", "requests")).toBe(true);
    expect(hasPermission("employee", "read", "assets")).toBe(true);

    expect(hasPermission("employee", "approve", "requests")).toBe(false);
    expect(hasPermission("employee", "read", "users")).toBe(false);
    expect(hasPermission("employee", "read", "purchases")).toBe(false);
    expect(hasPermission("employee", "read", "invoices")).toBe(false);
    expect(hasPermission("employee", "read", "reports")).toBe(false);
    expect(hasPermission("employee", "read", "audit_logs")).toBe(false);
    expect(hasPermission("employee", "update", "inventory")).toBe(false);
  });
});
