import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/db/mongodb";
import Invoice from "@/models/Invoice";
import { authorizeApi } from "@/lib/permissions/rbac";
import { fetchPrivateCloudinaryBuffer } from "@/lib/storage/cloudinary";
import { apiError, handleRouteError } from "@/lib/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await authorizeApi(req, {
      action: "download",
      resource: "invoices",
      allowedRoles: ["super_admin", "admin"],
    });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    await dbConnect();

    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: id }
      : { invoiceId: id.toUpperCase() };

    const invoice = await Invoice.findOne(query).select("+fileData").lean();
    if (!invoice) return apiError("Invoice not found", 404);

    let buffer: Buffer;
    if (invoice.storageProvider === "cloudinary") {
      buffer = await fetchPrivateCloudinaryBuffer(
        invoice.fileKey,
        invoice.mimeType || "application/pdf",
      );
    } else if (invoice.fileData) {
      buffer = Buffer.from(invoice.fileData, "base64");
    } else {
      return apiError("Invoice document payload unavailable", 404);
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": invoice.mimeType || "application/pdf",
        "Content-Disposition": `inline; filename="${encodeURIComponent(invoice.originalName || "invoice.pdf")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
