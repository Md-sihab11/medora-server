
import { randomUUID } from "node:crypto";
import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { SlotDocument } from "./availability.types.js";

interface AvailabilityLockDocument {
  _id: ObjectId;
  doctorId: ObjectId;
  token: string;
  leaseUntil: Date;
}

type LockResult<T> =
  | { acquired: true; value: T }
  | { acquired: false };

const LOCK_LEASE_MS = 60 * 1000;

export const getSlotsCollection = (): Collection<SlotDocument> =>
  getDatabase().collection<SlotDocument>("slots");

const getLocksCollection = (): Collection<AvailabilityLockDocument> =>
  getDatabase().collection<AvailabilityLockDocument>("availability_locks");

export const ensureAvailabilityIndexes = async (): Promise<void> => {
  await getSlotsCollection().createIndex(
    { doctorId: 1, startAt: 1 },
    { unique: true, name: "slots_doctor_start_unique" }
  );

  await getSlotsCollection().createIndex(
    { clinicId: 1, status: 1, startAt: 1 },
    { name: "slots_clinic_status_start" }
  );

  await getSlotsCollection().createIndex(
    { doctorId: 1, startAt: 1, endAt: 1 },
    { name: "slots_doctor_time_range" }
  );

  await getLocksCollection().createIndex(
    { doctorId: 1 },
    { unique: true, name: "availability_lock_doctor_unique" }
  );
};

/**
 * Serializes availability writes for one doctor across
 * multiple API instances.
 *
 * The lease allows another request to recover if the
 * server crashes before releasing the lock.
 */
export const withDoctorAvailabilityLock = async <T>(
  doctorId: ObjectId,
  operation: () => Promise<T>
): Promise<LockResult<T>> => {
  const token = randomUUID();
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + LOCK_LEASE_MS);

  try {
    const lockResult = await getLocksCollection().updateOne(
      {
        doctorId,
        leaseUntil: { $lte: now },
      },
      {
        $set: {
          token,
          leaseUntil,
        },
        $setOnInsert: {
          _id: new ObjectId(),
          doctorId,
        },
      },
      { upsert: true }
    );

    if (lockResult.matchedCount !== 1 && lockResult.upsertedCount !== 1) {
      return { acquired: false };
    }
  } catch (error) {
    // Another request may have acquired this doctor's lock.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return { acquired: false };
    }

    throw error;
  }

  try {
    const value = await operation();
    return { acquired: true, value };
  } finally {
    await getLocksCollection().deleteOne({
      doctorId,
      token,
    });
  }
};

export const insertSlot = async (
  input: Omit<SlotDocument, "_id">
): Promise<SlotDocument> => {
  const document: SlotDocument = {
    _id: new ObjectId(),
    ...input,
  };

  await getSlotsCollection().insertOne(document);
  return document;
};

export const listAvailableSlots = (filter: {
  doctorId?: ObjectId;
  clinicId?: ObjectId;
  from: Date;
  to: Date;
}): Promise<SlotDocument[]> => {
  const query: {
    status: "AVAILABLE";
    startAt: { $gte: Date; $lte: Date };
    doctorId?: ObjectId;
    clinicId?: ObjectId;
  } = {
    status: "AVAILABLE",
    startAt: { $gte: filter.from, $lte: filter.to },
  };

  if (filter.doctorId) query.doctorId = filter.doctorId;
  if (filter.clinicId) query.clinicId = filter.clinicId;

  return getSlotsCollection()
    .find(query)
    .sort({ startAt: 1 })
    .limit(200)
    .toArray();
};

export const listDoctorSlots = (
  doctorId: ObjectId
): Promise<SlotDocument[]> =>
  getSlotsCollection()
    .find({ doctorId })
    .sort({ startAt: 1 })
    .toArray();

export const updateSlot = async (
  id: ObjectId,
  doctorId: ObjectId,
  changes: Pick<SlotDocument, "startAt" | "endAt">
): Promise<SlotDocument | null> => {
  const result = await getSlotsCollection().updateOne(
    {
      _id: id,
      doctorId,
      status: "AVAILABLE",
      startAt: { $gt: new Date() },
    },
    {
      $set: {
        ...changes,
        updatedAt: new Date(),
      },
    }
  );

  if (result.matchedCount === 0) return null;

  return getSlotsCollection().findOne({ _id: id });
};

export const deleteAvailableSlot = async (
  id: ObjectId,
  doctorId: ObjectId
): Promise<boolean> => {
  const result = await getSlotsCollection().deleteOne({
    _id: id,
    doctorId,
    status: "AVAILABLE",
    startAt: { $gt: new Date() },
  });

  return result.deletedCount === 1;
};
