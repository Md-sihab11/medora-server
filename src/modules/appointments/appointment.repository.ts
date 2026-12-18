import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { AppointmentDocument } from "./appointment.types.js";
const collection = (): Collection<AppointmentDocument> => getDatabase().collection("appointments");
export const ensureAppointmentIndexes = async (): Promise<void> => {
  await collection().createIndex({ patientId: 1, createdAt: -1 }, { name: "appointments_patient_created" });
  await collection().createIndex({ doctorId: 1, startAt: 1 }, { name: "appointments_doctor_start" });
  try {
    await collection().dropIndex("appointments_slot_unique");
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && (error.code === 27 || error.code === 26))) throw error;
  }
  await collection().createIndex(
    { slotId: 1 },
    { unique: true, partialFilterExpression: { status: "BOOKED" }, name: "appointments_active_slot_unique" }
  );
};
export const insertAppointment = async (doc: Omit<AppointmentDocument, "_id">): Promise<AppointmentDocument> => {
  const document: AppointmentDocument = { _id: new ObjectId(), ...doc };
  await collection().insertOne(document);
  return document;
};
export const listPatientAppointments = (patientId: ObjectId): Promise<AppointmentDocument[]> =>
  collection().find({ patientId }).sort({ startAt: -1 }).toArray();
export const listDoctorAppointments = (doctorId: ObjectId): Promise<AppointmentDocument[]> =>
  collection().find({ doctorId }).sort({ startAt: 1 }).toArray();
export const findAppointmentById = (id: ObjectId): Promise<AppointmentDocument | null> =>
  collection().findOne({ _id: id });

export const updateAppointmentStatus = async (id: ObjectId, status: AppointmentDocument["status"]): Promise<AppointmentDocument | null> => {
  const result = await collection().updateOne({ _id: id, status: "BOOKED" }, { $set: { status, updatedAt: new Date() } });
  if (result.matchedCount === 0) return null;
  return findAppointmentById(id);
};


export const updateAppointmentPaymentStatus = async (
  id: ObjectId,
  paymentStatus: "PENDING" | "PAID" | "FAILED"
): Promise<void> => {
  const filter =
    paymentStatus === "PAID"
      ? { _id: id }
      : { _id: id, paymentStatus: { $ne: "PAID" } };

  await collection().updateOne(
    filter,
    {
      $set: {
        paymentStatus,
        updatedAt: new Date(),
      },
    }
  );
};
