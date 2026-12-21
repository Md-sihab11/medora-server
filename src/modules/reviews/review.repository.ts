import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { ReviewDocument } from "./review.types.js";

const collection = (): Collection<ReviewDocument> =>
  getDatabase().collection<ReviewDocument>("reviews");

export const ensureReviewIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { appointmentId: 1 },
    { unique: true, name: "reviews_appointment_unique" }
  );
  await collection().createIndex(
    { doctorId: 1, createdAt: -1 },
    { name: "reviews_doctor_created" }
  );
};

export const insertReview = async (
  doc: Omit<ReviewDocument, "_id">
): Promise<ReviewDocument> => {
  const document: ReviewDocument = { _id: new ObjectId(), ...doc };
  await collection().insertOne(document);
  return document;
};

export const listDoctorReviews = (
  doctorId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<ReviewDocument[]> =>
  collection()
    .find({ doctorId })
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countDoctorReviews = (doctorId: ObjectId): Promise<number> =>
  collection().countDocuments({ doctorId });

export const getDoctorRating = async (
  doctorId: ObjectId
): Promise<{ average: number; count: number }> => {
  const [result] = await collection()
    .aggregate<{ average: number; count: number }>([
      { $match: { doctorId } },
      {
        $group: {
          _id: null,
          average: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          average: { $round: ["$average", 2] },
          count: 1,
        },
      },
    ])
    .toArray();

  return result ?? { average: 0, count: 0 };
};
