import { inngest } from "@/lib/inngest";
import dbConnect from "@/lib/db/mongodb";
import { ReportFile } from "@/models";
import { getMonthlyExpenseReportData } from "@/services/report.service";
import { generateCode, formatCurrency } from "@/lib/utils";
import { notifyRoleUsers } from "@/lib/realtime/ably";

export async function runScheduledMonthlyReportJob() {
  await dbConnect();
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const month = prevMonthDate.getMonth() + 1;
  const year = prevMonthDate.getFullYear();

  const report = await getMonthlyExpenseReportData({ month, year });
  const dedupKey = `monthly-report:${year}-${String(month).padStart(2, "0")}`;

  await ReportFile.create({
    reportId: generateCode("RPT"),
    name: report.title,
    type: "monthly",
    format: "json",
    filters: { month, year },
    summary: report.summary,
  });

  const totalSpentRupees = Number(report.summary.totalExpenditure || 0);
  await notifyRoleUsers("super_admin", {
    type: "scheduled_report",
    title: `Monthly Report Ready (${month}/${year})`,
    message: `${report.title}: ${report.rows.length} orders totaling ${formatCurrency(totalSpentRupees)}. Download PDF/Excel from Reports.`,
    data: { month, year, summary: report.summary },
    dedupKey,
    dashboardEvent: "scheduled_report",
  });

  return { month, year, totalOrders: report.rows.length };
}

export const generateMonthlyMDReport = inngest.createFunction(
  {
    id: "monthly-md-expense-report",
    name: "Scheduled Monthly MD Expense Report",
    triggers: [{ cron: "0 6 1 * *" }],
  },
  async ({ step }) => {
    return await step.run("generate-monthly-md-report", async () => {
      return await runScheduledMonthlyReportJob();
    });
  },
);
