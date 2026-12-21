
import type { ObjectId } from "mongodb";

export const USER_ROLES = {
  PATIENT: "PATIENT",
  DOCTOR: "DOCTOR",
  ADMIN: "ADMIN",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const ACCOUNT_STATUSES = {
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;

export type AccountStatus =
  (typeof ACCOUNT_STATUSES)[keyof typeof ACCOUNT_STATUSES];

export interface UserDocument {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;

  phone?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;

  role: UserRole;
  accountStatus: AccountStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export type NewUser = Omit<UserDocument, "_id">;

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

export type PublicUser = AuthenticatedUser & {
  phone: string | null;
  bio: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ProfileUpdate = Partial<
  Pick<UserDocument, "name" | "phone" | "bio" | "avatarUrl">
>;

export const toPublicUser = (user: UserDocument): PublicUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  phone: user.phone ?? null,
  bio: user.bio ?? null,
  avatarUrl: user.avatarUrl ?? null,
  role: user.role,
  accountStatus: user.accountStatus,
  emailVerifiedAt: user.emailVerifiedAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});
