import type { Request, Response, NextFunction } from "express";
import { AppError } from "../application/errors/app-error.js";

type MiddlewareError = Error & {
  status?: number;
  type?: string;
};

export const globalErrorHandler = (
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = "Internal Server Error";

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
  } else {
    const middlewareError = error as MiddlewareError;

    if (
      middlewareError.type === "entity.parse.failed" ||
      (middlewareError instanceof SyntaxError && "body" in middlewareError)
    ) {
      statusCode = 400;
      message = "Request body contains invalid JSON";
    } else if (
      middlewareError.type === "entity.too.large" ||
      middlewareError.status === 413
    ) {
      statusCode = 413;
      message = "Request body is too large";
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== "production" && {
      stack: error.stack,
    }),
  });
};
