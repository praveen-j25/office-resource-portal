import { NextRequest } from "next/server";
import { handleReportRequest } from "@/lib/reports/route-handler";
import { getRequestReportData } from "@/services/report.service";

export async function GET(req: NextRequest) {
  return handleReportRequest(req, "requests", getRequestReportData);
}
