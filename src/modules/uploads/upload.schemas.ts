import { z } from "zod";

export const uploadImageSchema = z.object({
  imageBase64: z.string().min(100).max(7_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  fileName: z.string().trim().min(1).max(120).optional(),
}).strict();

export type UploadImageInput = z.infer<typeof uploadImageSchema>;
