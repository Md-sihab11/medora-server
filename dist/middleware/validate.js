import { AppError } from "../application/errors/app-error.js";
export const validateBody = (schema) => {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            next(new AppError(400, result.error.issues[0]?.message ?? "Invalid request body"));
            return;
        }
        req.body = result.data;
        next();
    };
};
//# sourceMappingURL=validate.js.map