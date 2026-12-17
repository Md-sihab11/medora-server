import type { Collection, ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { SlotDocument } from "./availability.types.js";
export const getSlotsCollection = (): Collection<SlotDocument> => getDatabase().collection("slots");
export const ensureAvailabilityIndexes = async (): Promise<void> => {
  await getSlotsCollection().createIndex({ doctorId: 1, startAt: 1 }, { unique: true, name: "slots_doctor_start_unique" });
  await getSlotsCollection().createIndex({ clinicId: 1, status: 1, startAt: 1 }, { name: "slots_clinic_status_start" });
};
export const insertSlot = async (input: Omit<SlotDocument, "_id">): Promise<SlotDocument> => {
  const document: SlotDocument = { _id: new ObjectId(), ...input };
  await getSlotsCollection().insertOne(document);
  return document;
};
export const listAvailableSlots = (filter: { doctorId?: ObjectId; clinicId?: ObjectId; from: Date; to: Date }): Promise<SlotDocument[]> => {
  const query: { status: "AVAILABLE"; startAt: { $gte: Date; $lte: Date }; doctorId?: ObjectId; clinicId?: ObjectId } = { status: "AVAILABLE", startAt: { $gte: filter.from, $lte: filter.to } };
  if (filter.doctorId) query.doctorId = filter.doctorId;
  if (filter.clinicId) query.clinicId = filter.clinicId;
  return getSlotsCollection().find(query).sort({ startAt: 1 }).limit(200).toArray();
};
export const listDoctorSlots = (doctorId: ObjectId): Promise<SlotDocument[]> =>
  getSlotsCollection().find({ doctorId }).sort({ startAt: 1 }).toArray();

export const updateSlot = async (
  id: ObjectId,
  doctorId: ObjectId,
  changes: Pick<SlotDocument, "startAt" | "endAt">
): Promise<SlotDocument | null> => {
  const result = await getSlotsCollection().updateOne(
    { _id: id, doctorId, status: "AVAILABLE", startAt: { $gt: new Date() } },
    { $set: { ...changes, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) return null;
  return getSlotsCollection().findOne({ _id: id });
};

export const deleteAvailableSlot = async (id: ObjectId, doctorId: ObjectId): Promise<boolean> => {
  const result = await getSlotsCollection().deleteOne({
    _id: id, doctorId, status: "AVAILABLE", startAt: { $gt: new Date() },
  });
  return result.deletedCount === 1;
};
