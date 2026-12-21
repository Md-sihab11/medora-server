import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { SymptomLogDocument } from "./medical-record.types.js";

const collection = (): Collection<SymptomLogDocument> =>
  getDatabase().collection<SymptomLogDocument>("symptom_logs");

export const ensureMedicalRecordIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { patientId: 1, createdAt: -1 },
    { name: "symptom_logs_patient_created" }
  );
};

export const insertSymptomLog = async (
  input: Omit<SymptomLogDocument, "_id">
): Promise<SymptomLogDocument> => {
  const log: SymptomLogDocument = { _id: new ObjectId(), ...input };
  await collection().insertOne(log);
  return log;
};

export const listPatientSymptomLogs = (
  patientId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<SymptomLogDocument[]> =>
  collection()
    .find({ patientId })
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPatientSymptomLogs = (patientId: ObjectId): Promise<number> =>
  collection().countDocuments({ patientId });
