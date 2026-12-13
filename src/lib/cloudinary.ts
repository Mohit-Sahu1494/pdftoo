import { v2 as cloudinary } from "cloudinary";

function getCloudinaryCredentials() {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() || "",
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() || "",
  };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

function ensureCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are not configured."
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

function formatCloudinaryError(error: unknown): Error {
  const errObj = error as {
    message?: string;
    http_code?: number;
    name?: string;
    error?: { message?: string; http_code?: number };
  };
  const httpCode = errObj?.http_code ?? errObj?.error?.http_code;
  const rawMessage =
    errObj?.error?.message || errObj?.message || "Cloudinary upload failed";

  if (httpCode === 403) {
    return new Error(
      `Cloudinary upload forbidden (HTTP 403): API key lacks upload/create permissions or account access is restricted (${rawMessage}).`
    );
  }

  return new Error(
    httpCode ? `Cloudinary error (HTTP ${httpCode}): ${rawMessage}` : rawMessage
  );
}

export async function uploadPrivatePdf(
  fileKey: string,
  buffer: Buffer
): Promise<void> {
  ensureCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        type: "authenticated",
        public_id: fileKey,
        overwrite: true,
      },
      (error, result) => {
        if (error) {
          console.error("CLOUDINARY ERROR DETAILS:", {
            message: error.message,
            http_code: error.http_code,
            name: error.name,
            response: error.response,
          });
          reject(formatCloudinaryError(error));
          return;
        }

        if (!result) {
          reject(new Error("Cloudinary returned no result"));
          return;
        }

        console.log("Cloudinary upload successful:", result.public_id);
        resolve();
      }
    );
    uploadStream.end(buffer);
  });
}

export function getPrivatePdfUrl(
  fileKey: string,
  expiresInSeconds = 300
): string {
  ensureCloudinaryConfigured();

  return cloudinary.utils.private_download_url(fileKey, "", {
    resource_type: "raw",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });
}

export async function deleteCloudinaryPdf(fileKey: string): Promise<void> {
  if (!fileKey) return;
  ensureCloudinaryConfigured();

  const result = (await cloudinary.uploader.destroy(fileKey, {
    resource_type: "raw",
    type: "authenticated",
    invalidate: true,
  })) as { result?: string };

  if (result?.result && result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary delete failed: ${result.result}`);
  }
}
