import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest";
import { checkExpiryDates } from "@/jobs/expiry-checks";
import { checkWarrantyExpiry } from "@/jobs/warranty-reminders";
import { checkLowStock } from "@/jobs/low-stock-checks";
import { generateMonthlyMDReport } from "@/jobs/monthly-reports";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    checkExpiryDates,
    checkWarrantyExpiry,
    checkLowStock,
    generateMonthlyMDReport,
  ],
});
