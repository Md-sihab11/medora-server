import { ObjectId, type Collection } from "mongodb";

import { getDatabase } from "../../config/database.js";
import type {
  NewUser,
  ProfileUpdate,
  UserDocument,
} from "./user.types.js";

const USERS_COLLECTION = "users";

export const getUsersCollection = (): Collection<UserDocument> =>
  getDatabase().collection<UserDocument>(USERS_COLLECTION);

export const ensureUserIndexes = async (): Promise<void> => {
  const users = getUsersCollection();

  await users.createIndex(
    { email: 1 },
    { unique: true, name: "users_email_unique" }
  );

  await users.createIndex(
    { role: 1, accountStatus: 1 },
    { name: "users_role_account_status" }
  );
};

export const findUserByEmail = async (
  email: string
): Promise<UserDocument | null> =>
  getUsersCollection().findOne({
    email: email.trim().toLowerCase(),
  });

export const findUserById = async (
  id: UserDocument["_id"]
): Promise<UserDocument | null> =>
  getUsersCollection().findOne({ _id: id });

export const insertUser = async (
  user: NewUser
): Promise<UserDocument["_id"]> => {
  const document: UserDocument = {
    _id: new ObjectId(),
    ...user,
  };

  await getUsersCollection().insertOne(document);

  return document._id;
};

export const updateLastLogin = async (
  id: UserDocument["_id"],
  loggedInAt: Date,
  verifiedEmailAt?: Date
): Promise<void> => {
  await getUsersCollection().updateOne(
    { _id: id },
    {
      $set: {
        lastLoginAt: loggedInAt,
        updatedAt: loggedInAt,
        ...(verifiedEmailAt ? { emailVerifiedAt: verifiedEmailAt } : {}),
      },
    }
  );
};

export const updateUserProfile = async (
  userId: ObjectId,
  updates: ProfileUpdate
): Promise<UserDocument | null> => {
  const result = await getUsersCollection().updateOne(
    { _id: userId },
    {
      $set: {
        ...updates,
        updatedAt: new Date(),
      },
    }
  );

  if (result.matchedCount === 0) {
    return null;
  }

  return findUserById(userId);
};
