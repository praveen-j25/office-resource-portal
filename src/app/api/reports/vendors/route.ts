import { NextRequest } from "next/server";
import { handleReportRequest } from "@/lib/reports/route-handler";
import { getVendorReportData } from "@/services/report.service";

export async function GET(req: NextRequest) {
  return handleReportRequest(req, "vendors", () => getVendorReportData());
}
