import dbConnect from "@/lib/db/mongodb";
import {
  Purchase,
  Inventory,
  Request,
  WarrantyRecord,
  Vendor,
  AuditLog,
  ReportFile,
} from "@/models";
import { formatCurrency, formatDate, generateCode } from "@/lib/utils";
import { generateExcelReport, type ReportColumn } from "@/lib/reports/excel";
import { generatePDFReport } from "@/lib/reports/pdf";
import { recordAuditLog } from "./audit.service";

export interface ReportFilter {
  month?: number; // 1-12
  year?: number;
  from?: string;
  to?: string;
  product?: string;
  vendor?: string;
  department?: string;
}

export interface GeneratedReportResult {
  title: string;
  subtitle: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summary: Record<string, string | number>;
  summaryLines: string[];
}

function buildDateRange(filter: ReportFilter) {
  if (filter.from || filter.to) {
    const range: Record<string, Date> = {};
    if (filter.from) range.$gte = new Date(filter.from);
    if (filter.to) {
      const end = new Date(filter.to);
      end.setHours(23, 59, 59, 999);
      range.$lte = end;
    }
    return range;
  }
  if (filter.month && filter.year) {
    const start = new Date(filter.year, filter.month - 1, 1);
    const end = new Date(filter.year, filter.month, 0, 23, 59, 59, 999);
    return { $gte: start, $lte: end };
  }
  if (filter.year) {
    return {
      $gte: new Date(filter.year, 0, 1),
      $lte: new Date(filter.year, 11, 31, 23, 59, 59, 999),
    };
  }
  return undefined;
}

export async function getMonthlyExpenseReportData(
  filter: ReportFilter,
): Promise<GeneratedReportResult> {
  await dbConnect();
  const now = new Date();
  const month = filter.month || now.getMonth() + 1;
  const year = filter.year || now.getFullYear();

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);

  const query: Record<string, unknown> = {
    status: { $ne: "cancelled" },
    purchaseDate: { $gte: start, $lte: end },
  };
  if (filter.product) query.product = filter.product;
  if (filter.vendor) query.vendor = filter.vendor;
  if (filter.department) query.department = filter.department;

  const purchases = await Purchase.find(query)
    .populate("product", "name productCode")
    .populate("vendor", "companyName gstin")
    .sort({ purchaseDate: -1 })
    .lean();

  let totalTaxablePaise = 0;
  let totalGstPaise = 0;
  let totalGrandPaise = 0;
  let totalPaidPaise = 0;

  const rows = purchases.map((p) => {
    const gst = (p.cgstAmount || 0) + (p.sgstAmount || 0) + (p.igstAmount || 0);
    const paid = p.paidAmount || (p.paymentStatus === "paid" ? p.grandTotal : 0);
    const pending = Math.max(0, (p.grandTotal || 0) - paid);
    totalTaxablePaise += p.taxableAmount || 0;
    totalGstPaise += gst;
    totalGrandPaise += p.grandTotal || 0;
    totalPaidPaise += paid;

    return {
      purchaseId: p.purchaseId,
      product: (p.product as unknown as { name?: string })?.name || "—",
      partNumber: p.partNumber || "—",
      vendor: (p.vendor as unknown as { companyName?: string })?.companyName || "—",
      vendorGstin: p.vendorGstin || (p.vendor as unknown as { gstin?: string })?.gstin || "—",
      invoiceNumber: p.invoiceNumber || "—",
      purchaseDate: formatDate(p.purchaseDate),
      taxable: formatCurrency(p.taxableAmount || 0, true),
      gst: formatCurrency(gst, true),
      grandTotal: formatCurrency(p.grandTotal || 0, true),
      paidAmount: formatCurrency(paid, true),
      outstanding: formatCurrency(pending, true),
      warrantyEnd: p.warrantyEndDate ? formatDate(p.warrantyEndDate) : "—",
      paymentStatus: p.paymentStatus,
    };
  });

  const outstandingPaise = Math.max(0, totalGrandPaise - totalPaidPaise);
  const monthLabel = start.toLocaleString("en-IN", { month: "long", year: "numeric" });

  return {
    title: `Monthly Expense Report — ${monthLabel}`,
    subtitle: `Actual recorded purchases (approved requests without purchases excluded) · ${purchases.length} orders`,
    columns: [
      { label: "PO ID", key: "purchaseId", width: 18 },
      { label: "Product", key: "product", width: 22 },
      { label: "Part No.", key: "partNumber", width: 15 },
      { label: "Vendor", key: "vendor", width: 20 },
      { label: "GSTIN", key: "vendorGstin", width: 18 },
      { label: "Invoice #", key: "invoiceNumber", width: 15 },
      { label: "Date", key: "purchaseDate", width: 13 },
      { label: "Taxable", key: "taxable", width: 14 },
      { label: "GST", key: "gst", width: 13 },
      { label: "Bill Total", key: "grandTotal", width: 15 },
      { label: "Paid", key: "paidAmount", width: 14 },
      { label: "Pending", key: "outstanding", width: 14 },
      { label: "Warranty End", key: "warrantyEnd", width: 14 },
      { label: "Payment", key: "paymentStatus", width: 13 },
    ],
    rows,
    summary: {
      month,
      year,
      totalOrders: purchases.length,
      totalPurchaseAmount: totalTaxablePaise / 100,
      totalGST: totalGstPaise / 100,
      totalExpenditure: totalGrandPaise / 100,
      paidAmount: totalPaidPaise / 100,
      pendingPaymentAmount: outstandingPaise / 100,
    },
    summaryLines: [
      `Total Expenditure: ${formatCurrency(totalGrandPaise, true)} | Total GST: ${formatCurrency(totalGstPaise, true)}`,
      `Paid: ${formatCurrency(totalPaidPaise, true)} | Pending Payment: ${formatCurrency(outstandingPaise, true)}`,
    ],
  };
}

export async function getPurchaseReportData(
  filter: ReportFilter,
): Promise<GeneratedReportResult> {
  await dbConnect();
  const query: Record<string, unknown> = { status: { $ne: "cancelled" } };
  const dateRange = buildDateRange(filter);
  if (dateRange) query.purchaseDate = dateRange;
  if (filter.product) query.product = filter.product;
  if (filter.vendor) query.vendor = filter.vendor;
  if (filter.department) query.department = filter.department;

  const purchases = await Purchase.find(query)
    .populate("product", "name productCode")
    .populate("vendor", "companyName gstin")
    .sort({ purchaseDate: -1 })
    .lean();

  let grandTotalPaise = 0;
  let gstPaise = 0;

  const rows = purchases.map((p) => {
    const gst = (p.cgstAmount || 0) + (p.sgstAmount || 0) + (p.igstAmount || 0);
    grandTotalPaise += p.grandTotal || 0;
    gstPaise += gst;
    return {
      purchaseId: p.purchaseId,
      product: (p.product as unknown as { name?: string })?.name || "—",
      partNumber: p.partNumber || "—",
      quantity: p.quantity,
      vendor: (p.vendor as unknown as { companyName?: string })?.companyName || "—",
      vendorGstin: p.vendorGstin || (p.vendor as unknown as { gstin?: string })?.gstin || "—",
      invoiceNumber: p.invoiceNumber || "—",
      purchaseDate: formatDate(p.purchaseDate),
      unitPrice: formatCurrency(p.unitPrice || 0, true),
      gst: formatCurrency(gst, true),
      grandTotal: formatCurrency(p.grandTotal || 0, true),
      warrantyEnd: p.warrantyEndDate ? formatDate(p.warrantyEndDate) : "—",
      status: p.status,
    };
  });

  return {
    title: "Product Purchase Report",
    subtitle: `Total orders: ${purchases.length}`,
    columns: [
      { label: "PO ID", key: "purchaseId", width: 18 },
      { label: "Product", key: "product", width: 22 },
      { label: "Part No.", key: "partNumber", width: 15 },
      { label: "Qty", key: "quantity", width: 8 },
      { label: "Vendor", key: "vendor", width: 20 },
      { label: "GSTIN", key: "vendorGstin", width: 18 },
      { label: "Invoice #", key: "invoiceNumber", width: 15 },
      { label: "Date", key: "purchaseDate", width: 13 },
      { label: "Unit Price", key: "unitPrice", width: 13 },
      { label: "GST", key: "gst", width: 13 },
      { label: "Bill Total", key: "grandTotal", width: 15 },
      { label: "Warranty End", key: "warrantyEnd", width: 14 },
      { label: "Status", key: "status", width: 13 },
    ],
    rows,
    summary: {
      totalOrders: purchases.length,
      totalGST: gstPaise / 100,
      grandTotal: grandTotalPaise / 100,
    },
    summaryLines: [
      `Orders: ${purchases.length} | Total GST: ${formatCurrency(gstPaise, true)} | Grand Total: ${formatCurrency(grandTotalPaise, true)}`,
    ],
  };
}

export async function getStockReportData(): Promise<GeneratedReportResult> {
  await dbConnect();
  const inventories = await Inventory.find()
    .populate("product", "name productCode unitOfMeasurement minimumStockLevel")
    .sort({ updatedAt: -1 })
    .lean();

  let totalAvailable = 0;
  let lowStockCount = 0;

  const rows = inventories.map((inv) => {
    const prod = inv.product as unknown as {
      name?: string;
      productCode?: string;
      minimumStockLevel?: number;
    };
    const isLow = (inv.availableStock || 0) <= (prod?.minimumStockLevel ?? 0);
    if (isLow) lowStockCount++;
    totalAvailable += inv.availableStock || 0;
    return {
      productCode: prod?.productCode || "—",
      product: prod?.name || "—",
      opening: inv.openingStock || 0,
      received: inv.receivedStock || 0,
      issued: inv.issuedStock || 0,
      returned: inv.returnedStock || 0,
      damaged: inv.damagedStock || 0,
      closing: inv.availableStock || 0,
      status: isLow ? "LOW STOCK" : "OK",
    };
  });

  return {
    title: "Inventory & Stock Report",
    subtitle: `${inventories.length} tracked products · ${lowStockCount} low stock`,
    columns: [
      { label: "Code", key: "productCode", width: 16 },
      { label: "Product", key: "product", width: 28 },
      { label: "Opening", key: "opening", width: 11 },
      { label: "Received", key: "received", width: 11 },
      { label: "Issued", key: "issued", width: 11 },
      { label: "Returned", key: "returned", width: 11 },
      { label: "Damaged", key: "damaged", width: 11 },
      { label: "Closing", key: "closing", width: 11 },
      { label: "Alert", key: "status", width: 13 },
    ],
    rows,
    summary: {
      trackedProducts: inventories.length,
      totalAvailableStock: totalAvailable,
      lowStockCount,
    },
    summaryLines: [
      `Tracked Products: ${inventories.length} | Total Available Units: ${totalAvailable} | Low Stock Items: ${lowStockCount}`,
    ],
  };
}

export async function getRequestReportData(
  filter: ReportFilter,
): Promise<GeneratedReportResult> {
  await dbConnect();
  const query: Record<string, unknown> = {};
  const dateRange = buildDateRange(filter);
  if (dateRange) query.createdAt = dateRange;
  if (filter.product) query.product = filter.product;
  if (filter.department) query.department = filter.department;

  const requests = await Request.find(query)
    .populate("employee", "firstName lastName employeeId")
    .populate("department", "name")
    .populate("product", "name")
    .sort({ createdAt: -1 })
    .lean();

  const rows = requests.map((r) => {
    const emp = r.employee as unknown as {
      firstName?: string;
      lastName?: string;
      employeeId?: string;
    };
    return {
      requestId: r.requestId,
      employee: emp ? `${emp.firstName} ${emp.lastName} (${emp.employeeId})` : "—",
      department: (r.department as unknown as { name?: string })?.name || "—",
      product: (r.product as unknown as { name?: string })?.name || "—",
      quantity: r.quantity,
      requestDate: formatDate(r.requestDate || r.createdAt),
      status: r.status,
    };
  });

  return {
    title: "Employee Product Request Report",
    subtitle: `${requests.length} requests`,
    columns: [
      { label: "Request ID", key: "requestId", width: 18 },
      { label: "Employee", key: "employee", width: 26 },
      { label: "Department", key: "department", width: 18 },
      { label: "Product", key: "product", width: 24 },
      { label: "Qty", key: "quantity", width: 8 },
      { label: "Date", key: "requestDate", width: 14 },
      { label: "Status", key: "status", width: 16 },
    ],
    rows,
    summary: { totalRequests: requests.length },
    summaryLines: [`Total Employee Requests: ${requests.length}`],
  };
}

export async function getWarrantyReportData(): Promise<GeneratedReportResult> {
  await dbConnect();
  const records = await WarrantyRecord.find()
    .populate({
      path: "asset",
      populate: { path: "product", select: "name" },
    })
    .sort({ warrantyEndDate: 1 })
    .lean();

  const rows = records.map((w) => {
    const asset = w.asset as unknown as {
      assetId?: string;
      serialNumber?: string;
      product?: { name?: string };
    };
    return {
      assetId: asset?.assetId || "—",
      product: asset?.product?.name || "—",
      serialNumber: asset?.serialNumber || "—",
      startDate: formatDate(w.warrantyStartDate),
      expiryDate: formatDate(w.warrantyEndDate),
      status: w.status,
    };
  });

  return {
    title: "IT Asset Warranty Report",
    subtitle: `${records.length} warranty-tracked assets`,
    columns: [
      { label: "Asset ID", key: "assetId", width: 18 },
      { label: "Product", key: "product", width: 26 },
      { label: "Serial Number", key: "serialNumber", width: 20 },
      { label: "Start Date", key: "startDate", width: 14 },
      { label: "Expiry Date", key: "expiryDate", width: 14 },
      { label: "Status", key: "status", width: 16 },
    ],
    rows,
    summary: { totalTrackedAssets: records.length },
    summaryLines: [`Warranty Tracked Assets: ${records.length}`],
  };
}

export async function getVendorReportData(): Promise<GeneratedReportResult> {
  await dbConnect();
  const [vendors, stats] = await Promise.all([
    Vendor.find().sort({ companyName: 1 }).lean(),
    Purchase.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: "$vendor",
          count: { $sum: 1 },
          totalPaise: { $sum: "$grandTotal" },
          gstPaise: {
            $sum: {
              $add: ["$cgstAmount", "$sgstAmount", "$igstAmount"],
            },
          },
          paidPaise: { $sum: "$paidAmount" },
        },
      },
    ]),
  ]);

  const map = new Map(stats.map((s) => [String(s._id), s]));

  const rows = vendors.map((v) => {
    const s = map.get(String(v._id));
    const total = s?.totalPaise || 0;
    const paid = s?.paidPaise || 0;
    return {
      vendorId: v.vendorId,
      companyName: v.companyName,
      gstin: v.gstin || "Unregistered",
      purchases: s?.count || 0,
      gstTotal: formatCurrency(s?.gstPaise || 0, true),
      totalSpend: formatCurrency(total, true),
      pending: formatCurrency(Math.max(0, total - paid), true),
    };
  });

  return {
    title: "Vendor Expenditure Report",
    subtitle: `${vendors.length} vendors`,
    columns: [
      { label: "Vendor ID", key: "vendorId", width: 16 },
      { label: "Vendor Name", key: "companyName", width: 26 },
      { label: "GSTIN", key: "gstin", width: 18 },
      { label: "Orders", key: "purchases", width: 10 },
      { label: "Total GST", key: "gstTotal", width: 15 },
      { label: "Total Spend", key: "totalSpend", width: 16 },
      { label: "Pending", key: "pending", width: 15 },
    ],
    rows,
    summary: { totalVendors: vendors.length },
    summaryLines: [`Total Registered Vendors: ${vendors.length}`],
  };
}

export async function getAuditReportData(
  filter: ReportFilter,
): Promise<GeneratedReportResult> {
  await dbConnect();
  const query: Record<string, unknown> = {};
  const dateRange = buildDateRange(filter);
  if (dateRange) query.timestamp = dateRange;

  const logs = await AuditLog.find(query)
    .populate("userId", "firstName lastName employeeId")
    .sort({ timestamp: -1 })
    .limit(500)
    .lean();

  const rows = logs.map((l) => {
    const u = l.userId as unknown as {
      firstName?: string;
      lastName?: string;
      employeeId?: string;
    };
    return {
      timestamp: formatDate(l.timestamp, "dd MMM yyyy HH:mm"),
      user: u ? `${u.firstName} ${u.lastName} (${u.employeeId})` : "System",
      role: l.userRole || "—",
      module: l.module,
      action: l.action,
      outcome: l.success ? "Success" : "Failed",
    };
  });

  return {
    title: "System Audit Report",
    subtitle: `Latest ${logs.length} audit entries`,
    columns: [
      { label: "Date & Time", key: "timestamp", width: 20 },
      { label: "User", key: "user", width: 24 },
      { label: "Role", key: "role", width: 14 },
      { label: "Module", key: "module", width: 14 },
      { label: "Action", key: "action", width: 24 },
      { label: "Outcome", key: "outcome", width: 12 },
    ],
    rows,
    summary: { entries: logs.length },
    summaryLines: [`Audit Entries Included: ${logs.length}`],
  };
}

export async function exportReportFile(params: {
  type: "monthly" | "stock" | "purchases" | "warranty" | "requests" | "vendors" | "audit";
  format: "excel" | "pdf";
  report: GeneratedReportResult;
  actor: { id: string; role: string; ipAddress?: string };
  filters?: Record<string, unknown>;
}) {
  const buffer =
    params.format === "excel"
      ? await generateExcelReport({
          title: params.report.title,
          subtitle: params.report.subtitle,
          columns: params.report.columns,
          rows: params.report.rows,
        })
      : await generatePDFReport({
          title: params.report.title,
          subtitle: params.report.subtitle,
          columns: params.report.columns,
          rows: params.report.rows,
          summaryLines: params.report.summaryLines,
        });

  await dbConnect();
  await ReportFile.create({
    reportId: generateCode("RPT"),
    name: params.report.title,
    type: params.type,
    format: params.format,
    filters: params.filters || {},
    generatedBy: params.actor.id,
    fileSize: buffer.length,
    summary: params.report.summary,
  });

  await recordAuditLog({
    userId: params.actor.id,
    userRole: params.actor.role,
    action: "REPORT_GENERATED",
    module: "reports",
    ipAddress: params.actor.ipAddress,
    newValue: { type: params.type, format: params.format },
  });

  return buffer;
}
