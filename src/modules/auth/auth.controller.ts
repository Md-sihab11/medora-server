import type { Request, Response } from "express";
import { sendResponse } from "../../lib/api-response.js";
import { AUTH_COOKIE_NAME, authCookieOptions } from "../../config/security.js";
import { getCurrentUser, loginUser, registerPatient } from "./auth.service.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

export const register = async (req: Request, res: Response): Promise<void> => {
  const result = await registerPatient(req.body as RegisterInput);
  res.cookie(AUTH_COOKIE_NAME, result.token, authCookieOptions);
  sendResponse(res, 201, { success: true, message: "Patient account created successfully", data: { user: result.user } });
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const result = await loginUser(req.body as LoginInput);
  res.cookie(AUTH_COOKIE_NAME, result.token, authCookieOptions);
  sendResponse(res, 200, { success: true, message: "Login successful", data: { user: result.user } });
};

export const logout = async (_req: Request, res: Response): Promise<void> => {
  res.clearCookie(AUTH_COOKIE_NAME, authCookieOptions);
  sendResponse(res, 200, { success: true, message: "Logout successful" });
};

export const me = async (req: Request, res: Response): Promise<void> => {
  const user = await getCurrentUser(req.currentUser!.id);
  sendResponse(res, 200, { success: true, message: "Current user retrieved successfully", data: { user } });
};
