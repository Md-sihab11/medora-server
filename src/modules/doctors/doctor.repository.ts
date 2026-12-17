import { ObjectId, type Collection, type Filter } from "mongodb";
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
  const document: DoctorDocument = { _id: new ObjectId(), ...input };
  await getDoctorsCollection().insertOne(document);
  return document;
};
export const listPendingDoctors = (): Promise<DoctorDocument[]> =>
  getDoctorsCollection().find({ verificationStatus: "PENDING_REVIEW" }).sort({ createdAt: 1 }).toArray();
export interface DoctorSearchFilter {
  departmentId?: ObjectId;
  clinicId?: ObjectId;
  userIds?: ObjectId[];
  minFee?: number;
  maxFee?: number;
  minExperience?: number;
  sort?: "fee-low" | "fee-high" | "experience" | "newest";
  skip?: number;
  limit?: number;
}
const buildDoctorSearchQuery = (filter: DoctorSearchFilter): Filter<DoctorDocument> => {
  const query: Filter<DoctorDocument> = { verificationStatus: "APPROVED" };
  if (filter.departmentId) query.departmentId = filter.departmentId;
  if (filter.clinicId) query.clinicIds = filter.clinicId;
  if (filter.userIds) query.userId = { $in: filter.userIds };
  if (filter.minFee !== undefined || filter.maxFee !== undefined) {
    const fee: { $gte?: number; $lte?: number } = {};
    if (filter.minFee !== undefined) fee.$gte = filter.minFee;
    if (filter.maxFee !== undefined) fee.$lte = filter.maxFee;
    query.consultationFee = fee;
  }
  if (filter.minExperience !== undefined) query.experienceYears = { $gte: filter.minExperience };
  return query;
};
export const listApprovedDoctors = (filter: DoctorSearchFilter): Promise<DoctorDocument[]> => {
  const sort = filter.sort === "fee-low" ? { consultationFee: 1 as const }
    : filter.sort === "fee-high" ? { consultationFee: -1 as const }
    : filter.sort === "experience" ? { experienceYears: -1 as const }
    : { createdAt: -1 as const };
  return getDoctorsCollection().find(buildDoctorSearchQuery(filter))
    .sort(sort).skip(filter.skip ?? 0).limit(filter.limit ?? 20).toArray();
};
export const countApprovedDoctors = (filter: DoctorSearchFilter): Promise<number> =>
  getDoctorsCollection().countDocuments(buildDoctorSearchQuery(filter));
export const updateDoctorReview = async (
  id: ObjectId,
  status: "APPROVED" | "REJECTED",
  reviewerId: ObjectId,
  note: string | null
): Promise<DoctorDocument | null> => {
  const result = await getDoctorsCollection().updateOne(
    { _id: id, verificationStatus: "PENDING_REVIEW" },
    { $set: { verificationStatus: status, verificationNote: note, reviewedAt: new Date(), reviewedBy: reviewerId, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) return null;
  return findDoctorById(id);
};
