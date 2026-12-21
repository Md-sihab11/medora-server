
import {
  ObjectId,
  type Collection,
  type Filter,
} from "mongodb";

import { getDatabase } from "../../config/database.js";
import type {
  DoctorDocument,
  NewDoctor,
} from "./doctor.types.js";

const COLLECTION = "doctors";

export const getDoctorsCollection = (): Collection<DoctorDocument> =>
  getDatabase().collection<DoctorDocument>(COLLECTION);

export const ensureDoctorIndexes = async (): Promise<void> => {
  const doctors = getDoctorsCollection();

  await doctors.createIndex(
    { userId: 1 },
    { unique: true, name: "doctors_user_unique" }
  );

  await doctors.createIndex(
    { verificationStatus: 1, createdAt: -1 },
    { name: "doctors_status_created" }
  );

  await doctors.createIndex(
    { departmentId: 1, verificationStatus: 1 },
    { name: "doctors_department_status" }
  );

  await doctors.createIndex(
    { clinicIds: 1, verificationStatus: 1 },
    { name: "doctors_clinic_status" }
  );

  await doctors.createIndex(
    { consultationFee: 1, verificationStatus: 1 },
    { name: "doctors_fee_status" }
  );

  await doctors.createIndex(
    { experienceYears: -1, verificationStatus: 1 },
    { name: "doctors_experience_status" }
  );
};

export const findDoctorById = (
  id: ObjectId
): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ _id: id });

export const findDoctorByUserId = (
  userId: ObjectId
): Promise<DoctorDocument | null> =>
  getDoctorsCollection().findOne({ userId });

export const insertDoctor = async (
  input: NewDoctor
): Promise<DoctorDocument> => {
  const document: DoctorDocument = {
    _id: new ObjectId(),
    ...input,
  };

  await getDoctorsCollection().insertOne(document);

  return document;
};

export const listPendingDoctors = (): Promise<DoctorDocument[]> =>
  getDoctorsCollection()
    .find({ verificationStatus: "PENDING_REVIEW" })
    .sort({ createdAt: 1 })
    .toArray();

export interface DoctorSearchFilter {
  departmentId?: ObjectId;
  clinicId?: ObjectId;
  cityClinicIds?: ObjectId[];

  userIds?: ObjectId[];
  searchText?: string;

  minFee?: number;
  maxFee?: number;

  minExperience?: number;
  maxExperience?: number;

  sort?: "fee-low" | "fee-high" | "experience" | "newest";

  skip?: number;
  limit?: number;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildDoctorSearchQuery = (
  filter: DoctorSearchFilter
): Filter<DoctorDocument> => {
  const query: Filter<DoctorDocument> = {
    verificationStatus: "APPROVED",
  };

  const conditions: Filter<DoctorDocument>[] = [];

  if (filter.departmentId) {
    query.departmentId = filter.departmentId;
  }

  if (filter.clinicId) {
    conditions.push({
      clinicIds: filter.clinicId,
    });
  }

  if (filter.cityClinicIds) {
    conditions.push({
      clinicIds: {
        $in: filter.cityClinicIds,
      },
    });
  }

  if (conditions.length > 0) {
    query.$and = conditions;
  }

  if (filter.searchText) {
    const regex = new RegExp(
      escapeRegex(filter.searchText),
      "i"
    );

    const searchConditions: Filter<DoctorDocument>[] = [
      { bio: regex },
      { qualifications: regex },
    ];

    if (filter.userIds) {
      searchConditions.push({
        userId: {
          $in: filter.userIds,
        },
      });
    }

    query.$or = searchConditions;
  } else if (filter.userIds) {
    query.userId = {
      $in: filter.userIds,
    };
  }

  if (
    filter.minFee !== undefined ||
    filter.maxFee !== undefined
  ) {
    const fee: {
      $gte?: number;
      $lte?: number;
    } = {};

    if (filter.minFee !== undefined) {
      fee.$gte = filter.minFee;
    }

    if (filter.maxFee !== undefined) {
      fee.$lte = filter.maxFee;
    }

    query.consultationFee = fee;
  }

  if (
    filter.minExperience !== undefined ||
    filter.maxExperience !== undefined
  ) {
    const experience: {
      $gte?: number;
      $lte?: number;
    } = {};

    if (filter.minExperience !== undefined) {
      experience.$gte = filter.minExperience;
    }

    if (filter.maxExperience !== undefined) {
      experience.$lte = filter.maxExperience;
    }

    query.experienceYears = experience;
  }

  return query;
};

export const listApprovedDoctors = (
  filter: DoctorSearchFilter
): Promise<DoctorDocument[]> => {
  const sort =
    filter.sort === "fee-low"
      ? { consultationFee: 1 as const, _id: 1 as const }
      : filter.sort === "fee-high"
        ? { consultationFee: -1 as const, _id: 1 as const }
        : filter.sort === "experience"
          ? { experienceYears: -1 as const, _id: 1 as const }
          : { createdAt: -1 as const, _id: 1 as const };

  return getDoctorsCollection()
    .find(buildDoctorSearchQuery(filter))
    .sort(sort)
    .skip(filter.skip ?? 0)
    .limit(filter.limit ?? 20)
    .toArray();
};

export const countApprovedDoctors = (
  filter: DoctorSearchFilter
): Promise<number> =>
  getDoctorsCollection().countDocuments(
    buildDoctorSearchQuery(filter)
  );

export const updateDoctorReview = async (
  id: ObjectId,
  status: "APPROVED" | "REJECTED",
  reviewerId: ObjectId,
  note: string | null
): Promise<DoctorDocument | null> => {
  const now = new Date();

  const result = await getDoctorsCollection().updateOne(
    {
      _id: id,
      verificationStatus: "PENDING_REVIEW",
    },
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

  if (result.matchedCount === 0) {
    return null;
  }

  return findDoctorById(id);
};
