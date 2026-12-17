import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format as dateFnsFormat } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats an amount in rupees or paise (when inPaise=true) as INR currency.
 */
export function formatCurrency(amount: number, inPaise = false): string {
  const rupees = inPaise ? amount / 100 : amount;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(rupees) ? rupees : 0);
}

/**
 * Formats a date input safely using date-fns.
 */
export function formatDate(
  value: Date | string | number | undefined | null,
  pattern = "dd MMM yyyy",
): string {
  if (!value) return "N/A";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "N/A";
  return dateFnsFormat(d, pattern);
}

/**
 * Integer-safe conversion from rupees to paise.
 */
export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Integer-safe conversion from paise to rupees.
 */
export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Validates Indian GSTIN format (15-character alphanumeric).
 * Note: Validates structural format only; does not verify live GST registration.
 */
export function isValidGSTIN(gstin: string): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
    gstin.trim().toUpperCase(),
  );
}

/**
 * Generates a unique prefixed business identifier.
 */
export function generateCode(prefix: string): string {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix.toUpperCase()}-${datePart}-${rand}`;
}
