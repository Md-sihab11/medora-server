import type { Request, Response, NextFunction } from "express";
import { AppError } from "../application/errors/app-error.js";
import { env } from "../config/env.js";

const allowedOrigin = new URL(env.CLIENT_URL).origin;
const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const verifyRequestOrigin = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!unsafeMethods.has(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin");
  const referer = req.get("referer");

  if (origin && origin !== allowedOrigin) {
    next(new AppError(403, "Request origin is not allowed"));
    return;
  }

  if (!origin && referer) {
    try {
      if (new URL(referer).origin !== allowedOrigin) {
        next(new AppError(403, "Request origin is not allowed"));
        return;
      }
    } catch {
      next(new AppError(403, "Invalid request origin"));
      return;
    }
  }

  next();
};
