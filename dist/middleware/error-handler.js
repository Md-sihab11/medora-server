import { AppError } from "../application/errors/app-error.js";
export const globalErrorHandler = (error, _req, res, _next) => {
    let statusCode = 500;
    let message = "Internal Server Error";
    if (error instanceof AppError) {
        statusCode = error.statusCode;
        message = error.message;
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
//# sourceMappingURL=error-handler.js.map