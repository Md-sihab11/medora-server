import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { ClinicDocument, NewClinic } from "./clinic.types.js";

const COLLECTION = "clinics";
export const getClinicsCollection = (): Collection<ClinicDocument> =>
  getDatabase().collection<ClinicDocument>(COLLECTION);

export const ensureClinicIndexes = async (): Promise<void> => {
  await getClinicsCollection().createIndex(
    { isActive: 1, city: 1, name: 1 },
    { name: "clinics_active_city_name" }
  );
  await getClinicsCollection().createIndex(
    { createdBy: 1 },
    { name: "clinics_created_by" }
  );
};

export const listClinics = (includeInactive = false): Promise<ClinicDocument[]> =>
  getClinicsCollection()
    .find(includeInactive ? {} : { isActive: true })
    .sort({ city: 1, name: 1 })
    .toArray();

export const findClinicById = (id: ObjectId): Promise<ClinicDocument | null> =>
  getClinicsCollection().findOne({ _id: id });

export const insertClinic = async (input: NewClinic): Promise<ClinicDocument> => {
  const document: ClinicDocument = { _id: new ObjectId(), ...input };
  await getClinicsCollection().insertOne(document);
  return document;
};

export const updateClinic = async (
  id: ObjectId,
  changes: Partial<Pick<ClinicDocument, "name" | "description" | "address" | "city" | "phone" | "logoUrl" | "coverImageUrl" | "isActive">>
): Promise<ClinicDocument | null> => {
  await getClinicsCollection().updateOne(
    { _id: id },
    { $set: { ...changes, updatedAt: new Date() } }
  );
  return findClinicById(id);
};
