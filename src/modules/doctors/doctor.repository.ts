import { ObjectId, type ClientSession, type Collection, type Filter } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { DoctorDocument, NewDoctor } from "./doctor.types.js";

const COLLECTION = "doctors";
export const getDoctorsCollection = (): Collection<DoctorDocument> =>
  getDatabase().collection<DoctorDocument>(COLLECTION);

export const ensureDoctorIndexes = async (): Promise<void> => {
  await getDoctorsCollection().createIndex(
    { userId: 1 },
    { unique: true, name: "doctors_user_unique" }
  );
  await getDoctorsCollection().createIndex(
    { verificationStatus: 1, createdAt: -1 },
    { name: "doctors_status_created" }
  );
  await getDoctorsCollection().createIndex(
    { departmentId: 1, verificationStatus: 1 },
    { name: "doctors_department_status" }
  );
  await getDoctorsCollection().createIndex(
    { clinicIds: 1, verificationStatus: 1 },
    { name: "doctors_clinic_status" }
  );
};

export const findDoctorById = (id: ObjectId, session?: ClientSession): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ _id: id }, session ? { session } : {});

export const findDoctorByUserId = (userId: ObjectId): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ userId });

export const insertDoctor = async (input: NewDoctor): Promise<DoctorDocument> => {
  const document: DoctorDocument = { _id: new ObjectId(), ...input };
  await getDoctorsCollection().insertOne(document);
  return document;
};

export const updateRejectedDoctorApplication = async (
  doctorId: ObjectId,
  userId: ObjectId,
  changes: Pick<
    DoctorDocument,
    "departmentId" | "clinicIds" | "qualifications" | "experienceYears" |
    "consultationFee" | "bio" | "licenseNumber"
  >
): Promise<DoctorDocument | null> => {
  const now = new Date();
  const result = await getDoctorsCollection().updateOne(
    {
      _id: doctorId,
      userId,
      verificationStatus: "REJECTED",
    },
    {
      $set: {
        ...changes,
        verificationStatus: "PENDING_REVIEW",
        verificationNote: null,
        reviewedAt: null,
        reviewedBy: null,
        updatedAt: now,
      },
    }
  );

  if (result.matchedCount === 0) return null;
  return findDoctorById(doctorId);
};

export const listPendingDoctors = (pagination: {
  skip: number;
  limit: number;
}): Promise<DoctorDocument[]> =>
  getDoctorsCollection()
    .find({ verificationStatus: "PENDING_REVIEW" })
    .sort({ createdAt: 1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPendingDoctors = (): Promise<number> =>
  getDoctorsCollection().countDocuments({ verificationStatus: "PENDING_REVIEW" });

export interface DoctorSearchFilter {
  departmentId?: ObjectId;
  clinicId?: ObjectId;
  clinicIds?: ObjectId[];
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
  if (filter.clinicId && filter.clinicIds) {
    query.clinicIds = { $all: [filter.clinicId], $in: filter.clinicIds };
  } else if (filter.clinicId) {
    query.clinicIds = filter.clinicId;
  } else if (filter.clinicIds) {
    query.clinicIds = { $in: filter.clinicIds };
  }
  if (filter.userIds) query.userId = { $in: filter.userIds };

  if (filter.minFee !== undefined || filter.maxFee !== undefined) {
    const fee: { $gte?: number; $lte?: number } = {};
    if (filter.minFee !== undefined) fee.$gte = filter.minFee;
    if (filter.maxFee !== undefined) fee.$lte = filter.maxFee;
    query.consultationFee = fee;
  }

  if (filter.minExperience !== undefined) {
    query.experienceYears = { $gte: filter.minExperience };
  }

  return query;
};

export const listApprovedDoctors = (filter: DoctorSearchFilter): Promise<DoctorDocument[]> => {
  const sort = filter.sort === "fee-low"
    ? { consultationFee: 1 as const }
    : filter.sort === "fee-high"
      ? { consultationFee: -1 as const }
      : filter.sort === "experience"
        ? { experienceYears: -1 as const }
        : { createdAt: -1 as const };

  return getDoctorsCollection()
    .find(buildDoctorSearchQuery(filter))
    .sort(sort)
    .skip(filter.skip ?? 0)
    .limit(filter.limit ?? 20)
    .toArray();
};

export const countApprovedDoctors = (filter: DoctorSearchFilter): Promise<number> =>
  getDoctorsCollection().countDocuments(buildDoctorSearchQuery(filter));

export const updateDoctorReview = async (
  id: ObjectId,
  status: "APPROVED" | "REJECTED",
  reviewerId: ObjectId,
  note: string | null
): Promise<DoctorDocument | null> => {
  const now = new Date();
  const result = await getDoctorsCollection().updateOne(
    { _id: id, verificationStatus: "PENDING_REVIEW" },
    {
      $set: {
        verificationStatus: status,
        verificationNote: note,
        reviewedAt: now,
        reviewedBy: reviewerId,
        updatedAt: now,
      },
    }
  );

  if (result.matchedCount === 0) return null;
  return findDoctorById(id);
};


export interface FeaturedDoctorRecord {
  _id: ObjectId;
  userId: ObjectId;
  name: string;
  departmentId: ObjectId;
  clinicIds: ObjectId[];
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  bio: string;
  rating: number;
  reviewCount: number;
  createdAt: Date;
}

export const listFeaturedDoctors = async (
  limit = 8,
  departmentIds?: ObjectId[]
): Promise<FeaturedDoctorRecord[]> =>
  getDoctorsCollection()
    .aggregate<FeaturedDoctorRecord>([
      {
        $match: {
          verificationStatus: "APPROVED",
          ...(departmentIds ? { departmentId: { $in: departmentIds } } : {}),
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $match: {
          "user.role": "DOCTOR",
          "user.accountStatus": "ACTIVE",
        },
      },
      {
        $lookup: {
          from: "reviews",
          let: { currentDoctorId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$doctorId", "$$currentDoctorId"] },
              },
            },
            {
              $group: {
                _id: null,
                rating: { $avg: "$rating" },
                reviewCount: { $sum: 1 },
              },
            },
          ],
          as: "reviewSummary",
        },
      },
      {
        $addFields: {
          rating: {
            $ifNull: [{ $arrayElemAt: ["$reviewSummary.rating", 0] }, 0],
          },
          reviewCount: {
            $ifNull: [{ $arrayElemAt: ["$reviewSummary.reviewCount", 0] }, 0],
          },
        },
      },
      { $sort: { rating: -1, reviewCount: -1, createdAt: -1 } },
      { $limit: limit },
      {
        $project: {
          _id: 1,
          userId: 1,
          name: "$user.name",
          departmentId: 1,
          clinicIds: 1,
          qualifications: 1,
          experienceYears: 1,
          consultationFee: 1,
          bio: 1,
          rating: { $round: ["$rating", 2] },
          reviewCount: 1,
          createdAt: 1,
        },
      },
    ])
    .toArray();
