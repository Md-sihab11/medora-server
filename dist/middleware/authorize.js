import { AppError } from "../application/errors/app-error.js";
export const authorize = (...allowedRoles) => (req, _res, next) => {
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
//# sourceMappingURL=authorize.js.map