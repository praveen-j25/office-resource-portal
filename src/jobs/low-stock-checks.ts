import { inngest } from "@/lib/inngest";
import dbConnect from "@/lib/db/mongodb";
import { Inventory } from "@/models";
import { notifyRoleUsers } from "@/lib/realtime/ably";

export async function runLowStockCheckJob() {
  await dbConnect();
  const inventories = await Inventory.find()
    .populate("product", "name productCode minimumStockLevel isActive")
    .lean();

  const dayKey = new Date().toISOString().slice(0, 10);
  let alertsSent = 0;

  for (const inv of inventories) {
    const product = inv.product as unknown as {
      _id: unknown;
      name: string;
      productCode: string;
      minimumStockLevel: number;
      isActive: boolean;
    };
    if (!product || !product.isActive) continue;

    if ((inv.availableStock || 0) <= (product.minimumStockLevel || 0)) {
      const dedupKey = `low-stock:${String(product._id)}:${dayKey}`;
      await Promise.all([
        notifyRoleUsers("admin", {
          type: "low_stock",
          title: "Low Stock Alert",
          message: `${product.name} (${product.productCode}) has ${inv.availableStock} units remaining (min: ${product.minimumStockLevel}).`,
          data: { productId: String(product._id), availableStock: inv.availableStock },
          dedupKey,
          dashboardEvent: "low_stock",
        }),
        notifyRoleUsers("super_admin", {
          type: "low_stock",
          title: "Low Stock Alert",
          message: `${product.name} (${product.productCode}) has ${inv.availableStock} units remaining.`,
          data: { productId: String(product._id), availableStock: inv.availableStock },
          dedupKey,
          dashboardEvent: "low_stock",
        }),
      ]);
      alertsSent++;
    }
  }

  return { checked: inventories.length, alertsSent };
}

export const checkLowStock = inngest.createFunction(
  {
    id: "daily-low-stock-checks",
    name: "Daily Low Stock Checks",
    triggers: [{ cron: "0 9 * * *" }],
  },
  async ({ step }) => {
    return await step.run("check-low-stock", async () => {
      return await runLowStockCheckJob();
    });
  },
);
