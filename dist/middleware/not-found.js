import { AppError } from "../application/errors/app-error.js";
export const notFoundHandler = (req, _res, next) => {
    next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};
//# sourceMappingURL=not-found.js.map