import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { findAppointmentById } from "../appointments/appointment.repository.js";
import { findDoctorById } from "../doctors/doctor.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import { getDoctorRating, insertReview, listDoctorReviews } from "./review.repository.js";

export const createReview = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const input = req.body as { appointmentId: string; rating: number; comment: string };
  const appointment = await findAppointmentById(new ObjectId(input.appointmentId));
  if (!appointment || !appointment.patientId.equals(new ObjectId(req.currentUser.id))) throw new AppError(404, "Patient appointment not found");
  if (appointment.status !== "COMPLETED") throw new AppError(409, "Only completed appointments can be reviewed");
  const now = new Date();
  try {
    const review = await insertReview({ appointmentId: appointment._id, patientId: appointment.patientId, doctorId: appointment.doctorId, rating: input.rating, comment: input.comment, createdAt: now, updatedAt: now });
    sendResponse(res, 201, { success: true, message: "Review submitted", data: { id: review._id.toString(), rating: review.rating } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new AppError(409, "This appointment has already been reviewed");
    throw error;
  }
});

export const getDoctorReviews = asyncHandler(async (req: Request, res: Response) => {
  const doctorParam = getRouteParam(req.params.doctorId);
  if (!doctorParam || !ObjectId.isValid(doctorParam)) throw new AppError(400, "Invalid doctor id");
  const doctorId = new ObjectId(doctorParam);
  const doctor = await findDoctorById(doctorId);
  if (!doctor || doctor.verificationStatus !== "APPROVED") throw new AppError(404, "Doctor not found");
  const [reviews, rating] = await Promise.all([
    listDoctorReviews(doctorId),
    getDoctorRating(doctorId),
  ]);

  const patientIds = [...new Map(
    reviews.map((review) => [
      review.patientId.toString(),
      review.patientId,
    ])
  ).values()];

  const reviewers = patientIds.length
    ? await getUsersCollection()
        .find(
          { _id: { $in: patientIds } },
          { projection: { name: 1, avatarUrl: 1 } }
        )
        .toArray()
    : [];

  const reviewersById = new Map(
    reviewers.map((reviewer) => [reviewer._id.toString(), reviewer])
  );

  sendResponse(res, 200, {
    success: true,
    message: "Doctor reviews retrieved",
    data: {
      rating,
      reviews: reviews.map((review) => {
        const reviewer = reviewersById.get(review.patientId.toString());

        return {
          id: review._id.toString(),
          rating: review.rating,
          comment: review.comment,
          reviewer: reviewer
            ? {
                id: reviewer._id.toString(),
                name: reviewer.name,
                avatarUrl: reviewer.avatarUrl ?? null,
              }
            : null,
          createdAt: review.createdAt,
        };
      }),
    },
  });
});
