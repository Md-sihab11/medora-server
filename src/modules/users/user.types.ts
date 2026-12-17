import type { ObjectId } from "mongodb";

export const USER_ROLES = {
  PATIENT: "PATIENT",
  DOCTOR: "DOCTOR",
  ADMIN: "ADMIN",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const ACCOUNT_STATUSES = {
  ACTIVE: "ACTIVE",
  PENDING: "PENDING",
  SUSPENDED: "SUSPENDED",
} as const;

export type AccountStatus =
  (typeof ACCOUNT_STATUSES)[keyof typeof ACCOUNT_STATUSES];

export const DOCTOR_VERIFICATION_STATUSES = {
  NOT_APPLICABLE: "NOT_APPLICABLE",
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

export type DoctorVerificationStatus =
  (typeof DOCTOR_VERIFICATION_STATUSES)[keyof typeof DOCTOR_VERIFICATION_STATUSES];

export interface UserDocument {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  doctorVerificationStatus: DoctorVerificationStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type NewUser = Omit<UserDocument, "_id">;

export type PublicUser = Pick<
  UserDocument,
  | "_id"
  | "name"
  | "email"
  | "role"
  | "accountStatus"
  | "emailVerified"
  | "doctorVerificationStatus"
  | "createdAt"
  | "updatedAt"
>;

export const toPublicUser = (user: UserDocument): PublicUser => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  accountStatus: user.accountStatus,
  emailVerified: user.emailVerified,
  doctorVerificationStatus: user.doctorVerificationStatus,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});
