import type { Request, Response } from "express";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { uploadImageToImgBB } from "./upload.service.js";

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const image = await uploadImageToImgBB(req.body);
  sendResponse(res, 201, {
    success: true,
    message: "Image uploaded successfully",
    data: image,
  });
});
