import { ObjectId, type Collection, type Filter } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { AppointmentDocument, AppointmentStatus, AttendanceStatus } from "./appointment.types.js";

const collection = (): Collection<AppointmentDocument> =>
  getDatabase().collection<AppointmentDocument>("appointments");

const ignoreMissingIndex = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error.code === 27 || error.code === 26);

export const ensureAppointmentIndexes = async (): Promise<void> => {
  const appointments = collection();

  await appointments.createIndex(
    { patientId: 1, createdAt: -1 },
    { name: "appointments_patient_created" }
  );
  await appointments.createIndex(
    { doctorId: 1, startAt: 1 },
    { name: "appointments_doctor_start" }
  );

  // Remove legacy unique indexes before installing the active-slot rule.
  // The old active-slot index used the same name but covered BOOKED only.
  // API listening starts only after this migration completes, so the brief
  // index replacement window is not exposed to incoming booking requests.
  for (const legacyIndexName of [
    "appointments_slot_unique",
    "appointments_active_slot_unique",
  ]) {
    try {
      await appointments.dropIndex(legacyIndexName);
    } catch (error) {
      if (!ignoreMissingIndex(error)) throw error;
    }
  }

  // Use a new name so a stale production index cannot conflict with the
  // updated partial filter. This covers both booked and in-progress visits.
  await appointments.createIndex(
    { slotId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: { $in: ["BOOKED", "IN_PROGRESS"] } },
      name: "appointments_active_slot_unique_v2",
    }
  );
};

export const insertAppointment = async (
  doc: Omit<AppointmentDocument, "_id">
): Promise<AppointmentDocument> => {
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

export const updateAppointmentStatus = async (
  id: ObjectId,
  status: AppointmentStatus
): Promise<AppointmentDocument | null> => {
  const filter: Filter<AppointmentDocument> =
    status === "CANCELLED"
      ? { _id: id, status: "BOOKED", paymentStatus: { $in: ["NOT_INTEGRATED", "FAILED"] } }
      : status === "IN_PROGRESS"
        ? { _id: id, status: "BOOKED", paymentStatus: { $ne: "PENDING" } }
        : { _id: id, status: { $in: ["BOOKED", "IN_PROGRESS"] }, paymentStatus: { $ne: "PENDING" } };

  const result = await collection().updateOne(
    filter,
    { $set: { status, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) return null;
  return findAppointmentById(id);
};

export const updateAppointmentAttendance = async (
  id: ObjectId,
  doctorId: ObjectId,
  attendanceStatus: AttendanceStatus
): Promise<boolean> => {
  const result = await collection().updateOne(
    { _id: id, doctorId, status: { $in: ["BOOKED", "IN_PROGRESS"] } },
    { $set: { attendanceStatus, updatedAt: new Date() } }
  );
  return result.matchedCount === 1;
};

export const updateAppointmentConsultationNotes = async (
  id: ObjectId,
  doctorId: ObjectId,
  consultationNotes: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    { _id: id, doctorId, status: { $in: ["IN_PROGRESS", "COMPLETED"] } },
    { $set: { consultationNotes, consultationNotesUpdatedAt: new Date(), updatedAt: new Date() } }
  );
  return result.matchedCount === 1;
};

/** Keep payment state transitions separate from appointment progress. */
export const updateAppointmentPaymentStatus = async (
  id: ObjectId,
  paymentStatus: AppointmentDocument["paymentStatus"]
): Promise<boolean> => {
  const filter: Filter<AppointmentDocument> = {
    _id: id,
    status: { $in: ["BOOKED", "IN_PROGRESS"] },
    ...(paymentStatus === "PAID"
      ? {}
      : { paymentStatus: { $ne: "PAID" as const } }),
  };
  const result = await collection().updateOne(
    filter,
    { $set: { paymentStatus, updatedAt: new Date() } }
  );
  return result.matchedCount === 1;
};
