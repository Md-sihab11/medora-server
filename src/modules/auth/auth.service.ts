import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { env } from "../../config/env.js";
import {
  ACCOUNT_STATUSES, findUserByEmail, findUserById, insertUser,
  toPublicUser, updateLastLogin, type PublicUser,
} from "../users/index.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const BCRYPT_ROUNDS = 12;

const createToken = (userId: string): string => {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as NonNullable<SignOptions["expiresIn"]>,
    algorithm: "HS256",
  };
  return jwt.sign({ sub: userId }, env.JWT_SECRET, options);
};

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export interface GoogleAccountProfile {
  email: string;
  name?: string;
  picture?: string;
}

export const registerPatient = async (input: RegisterInput): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();
  if (Buffer.byteLength(input.password, "utf8") > 72) {
    throw new AppError(400, "Password must not exceed 72 UTF-8 bytes");
  }
  if (await findUserByEmail(email)) throw new AppError(409, "An account with this email already exists");

  const now = new Date();
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  try {
    const userId = await insertUser({
      name: input.name.trim(), email, passwordHash, role: "PATIENT",
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
      emailVerifiedAt: null,
      createdAt: now, updatedAt: now, lastLoginAt: null,
    });
    const user = await findUserById(userId);
    if (!user) throw new AppError(500, "Could not create user account");
    return { token: createToken(userId.toString()), user: toPublicUser(user) };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new AppError(409, "An account with this email already exists");
    }
    throw error;
  }
};

export const loginUser = async (input: LoginInput): Promise<AuthResult> => {
  const user = await findUserByEmail(input.email.trim().toLowerCase());
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new AppError(401, "Invalid email or password");
  }
  if (user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) throw new AppError(403, "This account is suspended");

  const now = new Date();
  await updateLastLogin(user._id, now);
  user.lastLoginAt = now;
  user.updatedAt = now;
  return { token: createToken(user._id.toString()), user: toPublicUser(user) };
};

/**
 * Google returns a verified email from its UserInfo endpoint. Existing
 * accounts with that same verified email are signed in; otherwise a PATIENT
 * account is created with a random, unusable password hash.
 */
export const loginOrRegisterGoogleUser = async (
  profile: GoogleAccountProfile
): Promise<AuthResult> => {
  const email = profile.email.trim().toLowerCase();
  if (!email) throw new AppError(401, "Google did not provide a verified email");

  let user = await findUserByEmail(email);
  const now = new Date();

  if (!user) {
    const passwordHash = await bcrypt.hash(
      randomBytes(32).toString("hex"),
      BCRYPT_ROUNDS
    );

    try {
      const userId = await insertUser({
        name: profile.name?.trim() || email.split("@")[0] || "Medora Patient",
        email,
        passwordHash,
        role: "PATIENT",
        accountStatus: ACCOUNT_STATUSES.ACTIVE,
        ...(profile.picture?.startsWith("https://")
          ? { avatarUrl: profile.picture }
          : {}),
        emailVerifiedAt: now,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      });
      user = await findUserById(userId);
    } catch (error) {
      // A concurrent OAuth signup may have created this email first.
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
      ) {
        user = await findUserByEmail(email);
      } else {
        throw error;
      }
    }
  }

  if (!user) throw new AppError(500, "Could not create or retrieve the Google account");
  if (user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
    throw new AppError(403, "This account is suspended");
  }

  await updateLastLogin(user._id, now, now);
  user.lastLoginAt = now;
  user.updatedAt = now;
  user.emailVerifiedAt = now;

  return {
    token: createToken(user._id.toString()),
    user: toPublicUser(user),
  };
};

export const getCurrentUser = async (userId: string): Promise<PublicUser> => {
  if (!ObjectId.isValid(userId)) throw new AppError(401, "Invalid user session");
  const user = await findUserById(new ObjectId(userId));
  if (!user || user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) throw new AppError(401, "Account is unavailable");
  return toPublicUser(user);
};
