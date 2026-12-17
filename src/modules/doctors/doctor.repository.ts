import type { Collection, Filter, ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { DoctorDocument, NewDoctor } from "./doctor.types.js";

const COLLECTION = "doctors";
export const getDoctorsCollection = (): Collection<DoctorDocument> =>
  getDatabase().collection<DoctorDocument>(COLLECTION);

export const ensureDoctorIndexes = async (): Promise<void> => {
  await getDoctorsCollection().createIndex({ userId: 1 }, { unique: true, name: "doctors_user_unique" });
  await getDoctorsCollection().createIndex({ verificationStatus: 1, createdAt: -1 }, { name: "doctors_status_created" });
  await getDoctorsCollection().createIndex({ departmentId: 1, verificationStatus: 1 }, { name: "doctors_department_status" });
};

export const findDoctorById = (id: ObjectId): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ _id: id });
export const findDoctorByUserId = (userId: ObjectId): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ userId });
export const insertDoctor = async (input: NewDoctor): Promise<DoctorDocument> => {
  const result = await getDoctorsCollection().insertOne(input);
  return { _id: result.insertedId, ...input };
};
export const listPendingDoctors = (): Promise<DoctorDocument[]> =>
  getDoctorsCollection().find({ verificationStatus: "PENDING_REVIEW" }).sort({ createdAt: 1 }).toArray();
export const listApprovedDoctors = (filter: { departmentId?: ObjectId; clinicId?: ObjectId }): Promise<DoctorDocument[]> => {
  const query: Filter<DoctorDocument> = { verificationStatus: "APPROVED" };
  if (filter.departmentId) query.departmentId = filter.departmentId;
  if (filter.clinicId) query.clinicIds = filter.clinicId;
  return getDoctorsCollection().find(query).sort({ createdAt: -1 }).toArray();
};
export const updateDoctorReview = async (
  id: ObjectId,
  status: "APPROVED" | "REJECTED",
  reviewerId: ObjectId,
  note: string | null
): Promise<DoctorDocument | null> => {
  await getDoctorsCollection().updateOne(
    { _id: id, verificationStatus: "PENDING_REVIEW" },
    { $set: { verificationStatus: status, verificationNote: note, reviewedAt: new Date(), reviewedBy: reviewerId, updatedAt: new Date() } }
  );
  return findDoctorById(id);
};
