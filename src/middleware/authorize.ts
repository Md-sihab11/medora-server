import type { Request, Response, NextFunction } from "express";
import { AppError } from "../application/errors/app-error.js";
import type { UserRole } from "../modules/users/user.types.js";

export const authorize = (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (!allowedRoles.includes(req.currentUser.role)) {
      next(new AppError(403, "You do not have permission to perform this action"));
      return;
    }
    next();
  };
