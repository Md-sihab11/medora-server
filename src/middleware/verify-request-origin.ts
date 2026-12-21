import type { Request, Response, NextFunction } from "express";
import { AppError } from "../application/errors/app-error.js";
import { env } from "../config/env.js";

const allowedOrigin = new URL(env.CLIENT_URL).origin;
const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const stripeWebhookPath = "/api/payments/webhook";

export const verifyRequestOrigin = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!unsafeMethods.has(req.method)) {
    next();
    return;
  }

  // Stripe server-to-server callbacks are authenticated by their signature.
  if (req.path === stripeWebhookPath || req.originalUrl.split("?")[0] === stripeWebhookPath) {
    next();
    return;
  }

  const origin = req.get("origin");
  const referer = req.get("referer");

  if (!origin && !referer) {
    if (env.NODE_ENV === "production") {
      next(new AppError(403, "Request origin is required"));
      return;
    }

    next();
    return;
  }

  if (origin) {
    if (origin === "null" || origin !== allowedOrigin) {
      next(new AppError(403, "Request origin is not allowed"));
      return;
    }

    next();
    return;
  }

  try {
    if (!referer || new URL(referer).origin !== allowedOrigin) {
      next(new AppError(403, "Request origin is not allowed"));
      return;
    }
  } catch {
    next(new AppError(403, "Invalid request origin"));
    return;
  }

  next();
};
