export const sendResponse = (res, statusCode, options) => {
    res.status(statusCode).json({
        success: options.success,
        message: options.message,
        ...(options.data !== undefined && { data: options.data }),
        ...(options.meta !== undefined && { meta: options.meta }),
    });
};
//# sourceMappingURL=api-response.js.map