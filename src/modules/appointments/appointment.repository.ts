import {
  ObjectId,
  type ClientSession,
  type Collection,
  type Filter,
} from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { AppointmentDocument } from "./appointment.types.js";

const collection = (): Collection<AppointmentDocument> =>
  getDatabase().collection<AppointmentDocument>("appointments");

export const ensureAppointmentIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { patientId: 1, createdAt: -1 },
    { name: "appointments_patient_created" }
  );
  await collection().createIndex(
    { doctorId: 1, startAt: 1 },
    { name: "appointments_doctor_start" }
  );

  try {
    await collection().dropIndex("appointments_slot_unique");
  } catch (error) {
    if (
      !(
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error.code === 27 || error.code === 26)
      )
    ) {
      throw error;
    }
  }

  await collection().createIndex(
    { slotId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: "BOOKED" },
      name: "appointments_active_slot_unique",
    }
  );
};

export const insertAppointment = async (
  doc: Omit<AppointmentDocument, "_id">,
  session?: ClientSession
): Promise<AppointmentDocument> => {
  const document: AppointmentDocument = { _id: new ObjectId(), ...doc };
  await collection().insertOne(document, session ? { session } : {});
  return document;
};

export const listPatientAppointments = (
  patientId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<AppointmentDocument[]> =>
  collection()
    .find({ patientId })
    .sort({ startAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPatientAppointments = (patientId: ObjectId): Promise<number> =>
  collection().countDocuments({ patientId });

export const listDoctorAppointments = (
  doctorId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<AppointmentDocument[]> =>
  collection()
    .find({ doctorId })
    .sort({ startAt: 1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countDoctorAppointments = (doctorId: ObjectId): Promise<number> =>
  collection().countDocuments({ doctorId });

export const findAppointmentById = (
  id: ObjectId,
  session?: ClientSession
): Promise<AppointmentDocument | null> =>
  collection().findOne({ _id: id }, session ? { session } : {});

export const updateAppointmentStatus = async (
  id: ObjectId,
  status: AppointmentDocument["status"],
  session?: ClientSession
): Promise<AppointmentDocument | null> => {
  const filter: Filter<AppointmentDocument> =
    status === "CANCELLED"
      ? {
          _id: id,
          status: "BOOKED",
          paymentStatus: { $in: ["NOT_INTEGRATED", "FAILED"] },
        }
      : status === "IN_PROGRESS"
        ? {
            _id: id,
            status: "BOOKED",
            paymentStatus: { $ne: "PENDING" },
          }
        : status === "COMPLETED"
          ? {
              _id: id,
              status: "IN_PROGRESS",
              paymentStatus: { $ne: "PENDING" },
            }
        : { _id: id, status: "BOOKED" };

  const result = await collection().updateOne(
    filter,
    { $set: { status, updatedAt: new Date() } },
    session ? { session } : {}
  );

  if (result.matchedCount === 0) return null;
  return findAppointmentById(id, session);
};

export const updateAppointmentPaymentStatus = async (
  id: ObjectId,
  paymentStatus: "PENDING" | "PAID" | "FAILED"
): Promise<boolean> => {
  const filter: Filter<AppointmentDocument> = {
    _id: id,
    status: "BOOKED",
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
