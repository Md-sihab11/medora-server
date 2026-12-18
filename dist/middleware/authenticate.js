import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { AppError } from "../application/errors/app-error.js";
import { env } from "../config/env.js";
import { AUTH_COOKIE_NAME } from "../config/security.js";
import { findUserById } from "../modules/users/user.repository.js";
export const authenticate = async (req, _res, next) => {
    try {
        const token = req.cookies?.[AUTH_COOKIE_NAME];
        if (typeof token !== "string" || token.length === 0)
            throw new AppError(401, "Authentication required");
        const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
        if (typeof payload === "string" || typeof payload.sub !== "string" || !ObjectId.isValid(payload.sub)) {
            throw new AppError(401, "Invalid authentication token");
        }
        const user = await findUserById(new ObjectId(payload.sub));
        if (!user || user.accountStatus !== "ACTIVE")
            throw new AppError(401, "Account is unavailable");
        req.currentUser = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
            accountStatus: user.accountStatus,
        };
        next();
    }
    catch (error) {
        if (error instanceof AppError)
            return next(error);
        if (error instanceof jwt.JsonWebTokenError)
            return next(new AppError(401, "Invalid or expired authentication token"));
        next(error);
    }
};
//# sourceMappingURL=authenticate.js.map