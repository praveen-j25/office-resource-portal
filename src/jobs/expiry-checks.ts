import { inngest } from "@/lib/inngest";
import dbConnect from "@/lib/db/mongodb";
import { InventoryBatch } from "@/models";
import { notifyRoleUsers } from "@/lib/realtime/ably";

export async function runExpiryCheckJob(thresholdsDays: number[] = [30, 15, 7, 0]) {
  await dbConnect();
  const now = new Date();
  const maxDays = Math.max(...thresholdsDays);
  const horizon = new Date(now.getTime() + maxDays * 24 * 60 * 60 * 1000);
  const dayKey = now.toISOString().slice(0, 10);

  const batches = await InventoryBatch.find({
    quantity: { $gt: 0 },
    expiryDate: { $lte: horizon },
  })
    .populate("product", "name productCode")
    .lean();

  let alertsSent = 0;
  let blockedCount = 0;

  for (const batch of batches) {
    if (!batch.expiryDate) continue;
    const product = batch.product as unknown as {
      _id: unknown;
      name: string;
      productCode: string;
    };
    const daysLeft = Math.ceil(
      (new Date(batch.expiryDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (daysLeft <= 0) {
      if (!batch.isBlocked) {
        await InventoryBatch.findByIdAndUpdate(batch._id, {
          isBlocked: true,
          blockReason: "Automatically blocked upon expiry",
        });
        blockedCount++;
      }

      const dedupKey = `expiry-expired:${batch._id.toString()}:${dayKey}`;
      await Promise.all([
        notifyRoleUsers("admin", {
          type: "product_expired",
          title: "Expired Product Alert",
          message: `${product?.name || "Product"} (Batch ${batch.batchNumber}) has expired and is blocked.`,
          data: { batchId: batch._id.toString() },
          dedupKey,
          dashboardEvent: "product_expired",
        }),
        notifyRoleUsers("super_admin", {
          type: "product_expired",
          title: "Expired Product Alert",
          message: `${product?.name || "Product"} (Batch ${batch.batchNumber}) has expired.`,
          data: { batchId: batch._id.toString() },
          dedupKey,
          dashboardEvent: "product_expired",
        }),
      ]);
      alertsSent++;
      continue;
    }

    const matchedThreshold = [...thresholdsDays]
      .filter((t) => t > 0)
      .sort((a, b) => a - b)
      .find((t) => daysLeft <= t);

    if (matchedThreshold) {
      const dedupKey = `expiry-warn:${batch._id.toString()}:${matchedThreshold}d:${dayKey}`;
      await Promise.all([
        notifyRoleUsers("admin", {
          type: "expiry_warning",
          title: `Product Expiring in ${daysLeft} Days`,
          message: `${product?.name || "Product"} (Batch ${batch.batchNumber}) expires in ${daysLeft} days.`,
          data: { batchId: batch._id.toString(), daysLeft },
          dedupKey,
          dashboardEvent: "expiry_warning",
        }),
        notifyRoleUsers("super_admin", {
          type: "expiry_warning",
          title: `Product Expiring in ${daysLeft} Days`,
          message: `${product?.name || "Product"} (Batch ${batch.batchNumber}) expires in ${daysLeft} days.`,
          data: { batchId: batch._id.toString(), daysLeft },
          dedupKey,
          dashboardEvent: "expiry_warning",
        }),
      ]);
      alertsSent++;
    }
  }

  return { batchesChecked: batches.length, alertsSent, blockedCount };
}

export const checkExpiryDates = inngest.createFunction(
  {
    id: "daily-expiry-checks",
    name: "Daily Batch Expiry Checks",
    triggers: [{ cron: "0 7 * * *" }],
  },
  async ({ step }) => {
    return await step.run("check-expiring-batches", async () => {
      return await runExpiryCheckJob([30, 15, 7, 0]);
    });
  },
);
