import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { SlotDocument } from "./availability.types.js";
import { ensureScheduleLockIndexes } from "./schedule-lock.repository.js";

export interface AvailableSlotFilter {
  doctorId?: ObjectId;
  doctorIds?: ObjectId[];
  clinicId?: ObjectId;
  from: Date;
  to: Date;
  skip: number;
  limit: number;
}

const slots = (): Collection<SlotDocument> =>
  getDatabase().collection<SlotDocument>("slots");

export const getSlotsCollection = slots;

export const ensureAvailabilityIndexes = async (): Promise<void> => {
  await slots().createIndex(
    { doctorId: 1, startAt: 1 },
    { unique: true, name: "slots_doctor_start_unique" }
  );
  await slots().createIndex(
    { clinicId: 1, status: 1, startAt: 1 },
    { name: "slots_clinic_status_start" }
  );
  await slots().createIndex(
    { doctorId: 1, status: 1, startAt: 1 },
    { name: "slots_doctor_status_start" }
  );
  await ensureScheduleLockIndexes();
};

export const insertSlot = async (
  input: Omit<SlotDocument, "_id">
): Promise<SlotDocument> => {
  const document: SlotDocument = { _id: new ObjectId(), ...input };
  await slots().insertOne(document);
  return document;
};

const buildAvailableSlotQuery = (filter: AvailableSlotFilter) => ({
  status: "AVAILABLE" as const,
  startAt: { $gte: filter.from, $lte: filter.to },
  ...(filter.doctorId ? { doctorId: filter.doctorId } : {}),
  ...(filter.doctorIds ? { doctorId: { $in: filter.doctorIds } } : {}),
  ...(filter.clinicId ? { clinicId: filter.clinicId } : {}),
});

export const listAvailableSlots = (
  filter: AvailableSlotFilter
): Promise<SlotDocument[]> =>
  slots()
    .find(buildAvailableSlotQuery(filter))
    .sort({ startAt: 1 })
    .skip(filter.skip)
    .limit(filter.limit)
    .toArray();

export const countAvailableSlots = (
  filter: AvailableSlotFilter
): Promise<number> =>
  slots().countDocuments(buildAvailableSlotQuery(filter));

export const listDoctorSlots = (
  doctorId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<SlotDocument[]> =>
  slots()
    .find({ doctorId })
    .sort({ startAt: 1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countDoctorSlots = (doctorId: ObjectId): Promise<number> =>
  slots().countDocuments({ doctorId });

export const updateSlot = async (
  id: ObjectId,
  doctorId: ObjectId,
  changes: Pick<SlotDocument, "startAt" | "endAt" | "consultationFee" | "consultationMode">
): Promise<SlotDocument | null> => {
  const result = await slots().updateOne(
    { _id: id, doctorId, status: "AVAILABLE", startAt: { $gt: new Date() } },
    { $set: { ...changes, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) return null;
  return slots().findOne({ _id: id });
};

export const deleteAvailableSlot = async (
  id: ObjectId,
  doctorId: ObjectId
): Promise<boolean> => {
  const result = await slots().deleteOne({
    _id: id,
    doctorId,
    status: "AVAILABLE",
    startAt: { $gt: new Date() },
  });
  return result.deletedCount === 1;
};
