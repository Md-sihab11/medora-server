import { env } from "./env.js";
export const AUTH_COOKIE_NAME = "medora_access_token";
export const authCookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
};
//# sourceMappingURL=security.js.map