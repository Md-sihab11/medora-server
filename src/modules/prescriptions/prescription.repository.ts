import type { Collection, ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { PrescriptionDocument } from "./prescription.types.js";
const collection = (): Collection<PrescriptionDocument> => getDatabase().collection("prescriptions");
export const ensurePrescriptionIndexes = async (): Promise<void> => {
  await collection().createIndex({ appointmentId: 1 }, { unique: true, name: "prescriptions_appointment_unique" });
  await collection().createIndex({ patientId: 1, createdAt: -1 }, { name: "prescriptions_patient_created" });
};
export const insertPrescription = async (doc: Omit<PrescriptionDocument, "_id">): Promise<PrescriptionDocument> => {
  const document: PrescriptionDocument = { _id: new ObjectId(), ...doc };
  await collection().insertOne(document);
  return document;
};
export const listPrescriptionsForPatient = (patientId: ObjectId): Promise<PrescriptionDocument[]> =>
  collection().find({ patientId }).sort({ createdAt: -1 }).toArray();
export const findPrescriptionByAppointment = (appointmentId: ObjectId): Promise<PrescriptionDocument | null> =>
  collection().findOne({ appointmentId });
