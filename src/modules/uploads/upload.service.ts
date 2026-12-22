import { AppError } from "../../application/errors/app-error.js";
import { env } from "../../config/env.js";
import type { UploadImageInput } from "./upload.schemas.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const hasValidSignature = (buffer: Buffer, mimeType: UploadImageInput["mimeType"]): boolean => {
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (mimeType === "image/gif") {
    const signature = buffer.toString("ascii", 0, 6);
    return signature === "GIF87a" || signature === "GIF89a";
  }
  return false;
};

export const uploadImageToImgBB = async (input: UploadImageInput) => {
  if (!env.IMGBB_API_KEY) {
    throw new AppError(503, "Image uploads are not configured. Set IMGBB_API_KEY on the server.");
  }

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.imageBase64)) {
    throw new AppError(400, "Image must be valid base64 data");
  }

  const imageBuffer = Buffer.from(input.imageBase64, "base64");
  if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(400, "Image size must be between 1 byte and 5 MB");
  }

  if (!hasValidSignature(imageBuffer, input.mimeType)) {
    throw new AppError(400, "Image content does not match the selected image type");
  }

  const form = new URLSearchParams({
    key: env.IMGBB_API_KEY,
    image: input.imageBase64,
  });
  if (input.fileName) form.set("name", input.fileName);

  let response: Response;
  try {
    response = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new AppError(502, "Could not connect to the image hosting service");
  }

  const payload = await response.json().catch(() => null) as {
    success?: boolean;
    data?: { url?: string; display_url?: string; thumb?: { url?: string } };
  } | null;

  if (!response.ok || !payload?.success || !payload.data?.url) {
    throw new AppError(502, "Image hosting service rejected the upload");
  }

  return {
    imageUrl: payload.data.url,
    displayUrl: payload.data.display_url ?? payload.data.url,
    thumbnailUrl: payload.data.thumb?.url ?? payload.data.url,
    provider: "imgbb" as const,
  };
};
