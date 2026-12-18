import type { CookieOptions } from "express";
import { env } from "./env.js";

export const AUTH_COOKIE_NAME = "medora_access_token";

export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
};
