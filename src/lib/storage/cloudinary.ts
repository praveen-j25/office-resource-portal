import { v2 as cloudinary } from "cloudinary";

export interface StoredInvoiceUpload {
  fileUrl: string;
  fileKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  storageProvider: "cloudinary" | "local";
  fileData?: string;
}

function isCloudinaryConfigured(): boolean {
  const name = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!name || !key || !secret) return false;
  if (
    name.startsWith("your-") ||
    key.startsWith("your-") ||
    secret.startsWith("your-")
  ) {
    return false;
  }
  return true;
}

export async function uploadPrivateInvoiceFile(
  file: File,
  invoiceId: string,
): Promise<StoredInvoiceUpload> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const mimeType = file.type || "application/pdf";

  if (isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });

    const uploaded = await new Promise<{ public_id: string; secure_url: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "office-portal-invoices",
            public_id: invoiceId,
            resource_type: "auto",
            type: "authenticated",
          },
          (err, result) => {
            if (err || !result) {
              reject(err || new Error("Cloudinary upload failed"));
              return;
            }
            resolve({
              public_id: result.public_id,
              secure_url: result.secure_url,
            });
          },
        );
        stream.end(buffer);
      },
    );

    return {
      fileUrl: `/api/invoices/${invoiceId}/file`,
      fileKey: uploaded.public_id,
      originalName: file.name,
      mimeType,
      size: buffer.length,
      storageProvider: "cloudinary",
    };
  }

  // Private MongoDB-backed storage fallback (never exposed via public URL)
  return {
    fileUrl: `/api/invoices/${invoiceId}/file`,
    fileKey: `private/${invoiceId}/${file.name}`,
    originalName: file.name,
    mimeType,
    size: buffer.length,
    storageProvider: "local",
    fileData: buffer.toString("base64"),
  };
}

export async function fetchPrivateCloudinaryBuffer(
  fileKey: string,
  mimeType: string,
): Promise<Buffer> {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  const resourceType = mimeType.startsWith("image/") ? "image" : "raw";
  const signedUrl = cloudinary.url(fileKey, {
    resource_type: resourceType,
    type: "authenticated",
    sign_url: true,
    expires_at: Math.floor(Date.now() / 1000) + 120,
  });

  const res = await fetch(signedUrl);
  if (!res.ok) {
    throw new Error("Failed to retrieve invoice document from object storage");
  }
  return Buffer.from(await res.arrayBuffer());
}
