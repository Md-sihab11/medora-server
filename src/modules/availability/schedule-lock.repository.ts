import { randomUUID } from "node:crypto";
import { ObjectId, type Collection } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";

interface ScheduleLockDocument {
  _id?: ObjectId;
  doctorId: ObjectId;
  token: string | null;
  expiresAt: Date;
  updatedAt: Date;
}

const LOCK_LEASE_MS = 2 * 60 * 1000;

const getLockCollection = (): Collection<ScheduleLockDocument> =>
  getDatabase().collection<ScheduleLockDocument>("doctor_schedule_locks");

export const ensureScheduleLockIndexes = async (): Promise<void> => {
  await getLockCollection().createIndex(
    { doctorId: 1 },
    { unique: true, name: "doctor_schedule_lock_unique" }
  );
};

export const withDoctorScheduleLock = async <T>(
  doctorId: ObjectId,
  operation: () => Promise<T>
): Promise<T> => {
  const locks = getLockCollection();
  const now = new Date();

  try {
    await locks.updateOne(
      { doctorId },
      {
        $setOnInsert: {
          doctorId,
          token: null,
          expiresAt: new Date(0),
          updatedAt: new Date(0),
        },
      },
      { upsert: true }
    );
  } catch (error) {
    // A concurrent first-time lock insert may win the unique index race.
    if (
      !(
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
      )
    ) {
      throw error;
    }
  }

  const token = randomUUID();
  const lock = await locks.findOneAndUpdate(
    { doctorId, expiresAt: { $lte: now } },
    {
      $set: {
        token,
        expiresAt: new Date(now.getTime() + LOCK_LEASE_MS),
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!lock) {
    throw new AppError(409, "Doctor schedule is being updated. Please retry shortly");
  }

  try {
    return await operation();
  } finally {
    await locks.updateOne(
      { doctorId, token },
      {
        $set: {
          token: null,
          expiresAt: new Date(0),
          updatedAt: new Date(),
        },
      }
    );
  }
};
