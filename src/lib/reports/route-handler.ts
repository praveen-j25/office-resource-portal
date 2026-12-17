import { NextRequest, NextResponse } from "next/server";
import { authorizeApi } from "@/lib/permissions/rbac";
import { apiSuccess, handleRouteError, getClientIp } from "@/lib/security";
import {
  exportReportFile,
  type GeneratedReportResult,
  type ReportFilter,
} from "@/services/report.service";

export function parseReportFilter(req: NextRequest): ReportFilter {
  const sp = req.nextUrl.searchParams;
  const monthParam = sp.get("month");
  const yearParam = sp.get("year");
  return {
    month: monthParam ? Number(monthParam) : undefined,
    year: yearParam ? Number(yearParam) : undefined,
    from: sp.get("from") || undefined,
    to: sp.get("to") || undefined,
    product: sp.get("product") || undefined,
    vendor: sp.get("vendor") || undefined,
    department: sp.get("department") || undefined,
  };
}

export async function handleReportRequest(
  req: NextRequest,
  type: "monthly" | "stock" | "purchases" | "warranty" | "requests" | "vendors" | "audit",
  builder: (filter: ReportFilter) => Promise<GeneratedReportResult>,
) {
  try {
    const format = req.nextUrl.searchParams.get("format");
    const isDownload = format === "excel" || format === "pdf";

    const auth = await authorizeApi(req, {
      action: isDownload ? "download" : "read",
      resource: "reports",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const filter = parseReportFilter(req);
    const report = await builder(filter);

    if (format === "excel" || format === "pdf") {
      const buffer = await exportReportFile({
        type,
        format,
        report,
        actor: {
          id: auth.user!.id,
          role: auth.user!.role,
          ipAddress: getClientIp(req),
        },
        filters: filter as Record<string, unknown>,
      });

      const ext = format === "excel" ? "xlsx" : "pdf";
      const contentType =
        format === "excel"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/pdf";
      const filename = `${type}-report-${new Date().toISOString().slice(0, 10)}.${ext}`;

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    return apiSuccess(report);
  } catch (error) {
    return handleRouteError(error);
  }
}
