import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { AppError } from "../../application/errors/app-error.js";
import { env } from "../../config/env.js";
import { AUTH_COOKIE_NAME, authCookieOptions } from "../../config/security.js";
import { loginOrRegisterGoogleUser } from "./auth.service.js";
import type { UserRole } from "../users/user.types.js";

const STATE_COOKIE = "medora_google_oauth_state";
const VERIFIER_COOKIE = "medora_google_oauth_verifier";
const ROLE_COOKIE = "medora_google_oauth_role";
const MODE_COOKIE = "medora_google_oauth_mode";
const OAUTH_COOKIE_PATH = "/api/auth/google/callback";

const oauthCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: OAUTH_COOKIE_PATH,
  maxAge: 10 * 60 * 1000,
};

const appUrl = env.CLIENT_URL.replace(/\/+$/, "");
const redirectUri =
  env.GOOGLE_REDIRECT_URI || `${appUrl}/api/auth/google/callback`;

const redirectToLogin = (res: Response, reason: string): void => {
  res.redirect(`${appUrl}/login?oauth_error=${encodeURIComponent(reason)}`);
};

const clearOAuthCookies = (res: Response): void => {
  const options = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: OAUTH_COOKIE_PATH,
  };
  res.clearCookie(STATE_COOKIE, options);
  res.clearCookie(VERIFIER_COOKIE, options);
  res.clearCookie(ROLE_COOKIE, options);
  res.clearCookie(MODE_COOKIE, options);
};

const sameValue = (left: string, right: string): boolean => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
};

export const startGoogleOAuth = async (
  req: Request,
  res: Response
): Promise<void> => {
  const mode = req.query.mode === "signup" ? "signup" : "login";
  const queryRole = req.query.role;
  const requestedRole: UserRole =
    queryRole === "DOCTOR" || queryRole === "ADMIN" ? queryRole : "PATIENT";

  if (requestedRole === "ADMIN") {
    redirectToLogin(res, mode === "signup" ? "admin_signup_disabled" : "admin_google_disabled");
    return;
  }

  if (!env.CLIENT_ID || !env.CLIENT_SECRET) {
    redirectToLogin(res, "not_configured");
    return;
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  res.cookie(STATE_COOKIE, state, oauthCookieOptions);
  res.cookie(VERIFIER_COOKIE, verifier, oauthCookieOptions);
  res.cookie(ROLE_COOKIE, requestedRole, oauthCookieOptions);
  res.cookie(MODE_COOKIE, mode, oauthCookieOptions);

  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: env.CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();

  res.redirect(authorizationUrl.toString());
};

type GoogleTokenResponse = {
  access_token?: string;
};

type GoogleUserInfo = {
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export const googleCallback = async (
  req: Request,
  res: Response
): Promise<void> => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const providerError =
    typeof req.query.error === "string" ? req.query.error : "";
  const cookieState = req.cookies?.[STATE_COOKIE] as string | undefined;
  const verifier = req.cookies?.[VERIFIER_COOKIE] as string | undefined;
  const cookieRole = req.cookies?.[ROLE_COOKIE] as string | undefined;
  const requestedRole: UserRole =
    cookieRole === "DOCTOR" || cookieRole === "ADMIN" ? cookieRole : "PATIENT";
  const mode = req.cookies?.[MODE_COOKIE] === "signup" ? "signup" : "login";

  clearOAuthCookies(res);

  if (!state || !cookieState || !sameValue(state, cookieState)) {
    redirectToLogin(res, "invalid_state");
    return;
  }

  if (providerError) {
    redirectToLogin(res, providerError === "access_denied" ? "cancelled" : "failed");
    return;
  }

  if (!code || !verifier || !env.CLIENT_ID || !env.CLIENT_SECRET) {
    redirectToLogin(res, "failed");
    return;
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.CLIENT_ID,
        client_secret: env.CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      cache: "no-store",
    });

    if (!tokenResponse.ok) {
      redirectToLogin(res, "failed");
      return;
    }

    const tokens = (await tokenResponse.json()) as GoogleTokenResponse;
    if (!tokens.access_token) {
      redirectToLogin(res, "failed");
      return;
    }

    const userInfoResponse = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
        cache: "no-store",
      }
    );

    if (!userInfoResponse.ok) {
      redirectToLogin(res, "failed");
      return;
    }

    const profile = (await userInfoResponse.json()) as GoogleUserInfo;
    if (profile.email_verified !== true || !profile.email) {
      redirectToLogin(res, "unverified_email");
      return;
    }

    const result = await loginOrRegisterGoogleUser(
      {
        email: profile.email,
        ...(profile.name ? { name: profile.name } : {}),
        ...(profile.picture ? { picture: profile.picture } : {}),
      },
      { mode, role: requestedRole }
    );

    res.cookie(AUTH_COOKIE_NAME, result.token, authCookieOptions);
    res.redirect(`${appUrl}/oauth/callback?mode=${mode}&role=${requestedRole.toLowerCase()}`);
  } catch (error) {
    if (error instanceof AppError) {
      if (error.statusCode === 404) {
        redirectToLogin(res, "account_not_found");
        return;
      }
      if (error.statusCode === 403) {
        const reason = error.message.startsWith("This account is registered as")
          ? "role_mismatch"
          : error.message.includes("Admin accounts")
            ? "admin_signup_disabled"
            : "account_unavailable";
        redirectToLogin(res, reason);
        return;
      }
    }
    console.error(
      "[Google OAuth] Callback failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    redirectToLogin(res, "failed");
  }
};
