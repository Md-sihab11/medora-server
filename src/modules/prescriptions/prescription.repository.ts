import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { PrescriptionDocument } from "./prescription.types.js";

const collection = (): Collection<PrescriptionDocument> =>
  getDatabase().collection<PrescriptionDocument>("prescriptions");

export const ensurePrescriptionIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { appointmentId: 1 },
    { unique: true, name: "prescriptions_appointment_unique" }
  );
  await collection().createIndex(
    { patientId: 1, createdAt: -1 },
    { name: "prescriptions_patient_created" }
  );
};

export const insertPrescription = async (
  doc: Omit<PrescriptionDocument, "_id">
): Promise<PrescriptionDocument> => {
  const document: PrescriptionDocument = { _id: new ObjectId(), ...doc };
  await collection().insertOne(document);
  return document;
};

export const listPrescriptionsForPatient = (
  patientId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<PrescriptionDocument[]> =>
  collection()
    .find({ patientId })
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPrescriptionsForPatient = (patientId: ObjectId): Promise<number> =>
  collection().countDocuments({ patientId });

export const findPrescriptionByAppointment = (
  appointmentId: ObjectId
): Promise<PrescriptionDocument | null> =>
  collection().findOne({ appointmentId });
