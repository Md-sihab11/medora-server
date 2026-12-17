
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../application/errors/app-error.js";

export const notFoundHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
   next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};
