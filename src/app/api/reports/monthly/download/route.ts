import { NextRequest } from "next/server";
import { handleReportRequest } from "@/lib/reports/route-handler";
import { getMonthlyExpenseReportData } from "@/services/report.service";

export async function GET(req: NextRequest) {
  if (!req.nextUrl.searchParams.get("format")) {
    req.nextUrl.searchParams.set("format", "excel");
  }
  return handleReportRequest(req, "monthly", getMonthlyExpenseReportData);
}
