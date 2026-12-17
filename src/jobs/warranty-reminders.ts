import { inngest } from "@/lib/inngest";
import dbConnect from "@/lib/db/mongodb";
import { Asset, WarrantyRecord } from "@/models";
import { notifyRoleUsers } from "@/lib/realtime/ably";

export async function runWarrantyCheckJob(thresholdsDays: number[] = [60, 30, 7, 0]) {
  await dbConnect();
  const now = new Date();
  const maxDays = Math.max(...thresholdsDays);
  const horizon = new Date(now.getTime() + maxDays * 24 * 60 * 60 * 1000);
  const dayKey = now.toISOString().slice(0, 10);

  const records = await WarrantyRecord.find({
    warrantyEndDate: { $lte: horizon },
    status: { $nin: ["replaced", "under_repair"] },
  })
    .populate({
      path: "asset",
      populate: { path: "product", select: "name" },
    })
    .lean();

  let alertsSent = 0;

  for (const wr of records) {
    const asset = wr.asset as unknown as {
      _id: unknown;
      assetId: string;
      serialNumber: string;
      product?: { name?: string };
    };
    if (!asset) continue;

    const daysLeft = Math.ceil(
      (new Date(wr.warrantyEndDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (daysLeft <= 0) {
      await Promise.all([
        WarrantyRecord.findByIdAndUpdate(wr._id, {
          status: "expired",
          lastReminderSent: now,
        }),
        Asset.findByIdAndUpdate(asset._id, { warrantyStatus: "expired" }),
      ]);

      const dedupKey = `warranty-expired:${wr._id.toString()}:${dayKey}`;
      await Promise.all([
        notifyRoleUsers("admin", {
          type: "warranty_expired",
          title: "Asset Warranty Expired",
          message: `Warranty expired for ${asset.product?.name || "Asset"} (${asset.assetId}, SN: ${asset.serialNumber}).`,
          data: { assetId: String(asset._id) },
          dedupKey,
          dashboardEvent: "warranty_expired",
        }),
        notifyRoleUsers("super_admin", {
          type: "warranty_expired",
          title: "Asset Warranty Expired",
          message: `Warranty expired for ${asset.product?.name || "Asset"} (${asset.assetId}).`,
          data: { assetId: String(asset._id) },
          dedupKey,
          dashboardEvent: "warranty_expired",
        }),
      ]);
      alertsSent++;
      continue;
    }

    await Promise.all([
      WarrantyRecord.findByIdAndUpdate(wr._id, {
        status: "expiring_soon",
        lastReminderSent: now,
      }),
      Asset.findByIdAndUpdate(asset._id, { warrantyStatus: "expiring_soon" }),
    ]);

    const matchedThreshold = [...thresholdsDays]
      .filter((t) => t > 0)
      .sort((a, b) => a - b)
      .find((t) => daysLeft <= t);

    if (matchedThreshold) {
      const dedupKey = `warranty-warn:${wr._id.toString()}:${matchedThreshold}d:${dayKey}`;
      await Promise.all([
        notifyRoleUsers("admin", {
          type: "warranty_warning",
          title: `Warranty Expiring in ${daysLeft} Days`,
          message: `${asset.product?.name || "Asset"} (${asset.assetId}, SN: ${asset.serialNumber}) warranty expires in ${daysLeft} days.`,
          data: { assetId: String(asset._id), daysLeft },
          dedupKey,
          dashboardEvent: "warranty_warning",
        }),
        notifyRoleUsers("super_admin", {
          type: "warranty_warning",
          title: `Warranty Expiring in ${daysLeft} Days`,
          message: `${asset.product?.name || "Asset"} (${asset.assetId}) warranty expires in ${daysLeft} days.`,
          data: { assetId: String(asset._id), daysLeft },
          dedupKey,
          dashboardEvent: "warranty_warning",
        }),
      ]);
      alertsSent++;
    }
  }

  return { recordsChecked: records.length, alertsSent };
}

export const checkWarrantyExpiry = inngest.createFunction(
  {
    id: "daily-warranty-reminders",
    name: "Daily Warranty Expiry Reminders",
    triggers: [{ cron: "0 8 * * *" }],
  },
  async ({ step }) => {
    return await step.run("check-warranty-expiry", async () => {
      return await runWarrantyCheckJob([60, 30, 7, 0]);
    });
  },
);
