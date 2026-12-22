import type { Request, Response } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { answerAssistantQuestion } from "./assistant.service.js";

export const assistantChat = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await answerAssistantQuestion(req.body.messages);
    sendResponse(res, 200, {
      success: true,
      message: "Assistant response generated",
      data: result,
    });
  }
);
