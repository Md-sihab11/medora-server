import type { Request, Response } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { triageSymptoms } from "./triage.service.js";
export const triage = asyncHandler(async (req: Request, res: Response) => {
  const result = await triageSymptoms(req.body);
  sendResponse(res, 200, { success: true, message: "Specialty guidance generated. This is not a medical diagnosis.", data: result });
});
