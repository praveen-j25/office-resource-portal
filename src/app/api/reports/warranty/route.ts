import { NextRequest } from "next/server";
import { handleReportRequest } from "@/lib/reports/route-handler";
import { getWarrantyReportData } from "@/services/report.service";

export async function GET(req: NextRequest) {
  return handleReportRequest(req, "warranty", () => getWarrantyReportData());
}
