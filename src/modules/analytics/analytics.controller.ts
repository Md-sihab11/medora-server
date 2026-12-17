import type { Request, Response } from "express";
import { getDatabase } from "../../config/database.js";
import { sendResponse } from "../../lib/api-response.js";
import { asyncHandler } from "../../lib/async-handler.js";

export const getOperatorAnalytics = asyncHandler(async (_req: Request, res: Response) => {
  const appointments = getDatabase().collection("appointments");
  const [totalAppointments, statusCounts, monthlyVolume, doctorRatings, patientCount, doctorCount] = await Promise.all([
    appointments.countDocuments(),
    appointments.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { _id: 1, count: 1 } },
    ]).toArray(),
    appointments.aggregate<{ month: string; count: number }>([
      { $match: { createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1) } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $project: { _id: 0, month: "$_id", count: 1 } },
      { $sort: { month: 1 } },
    ]).toArray(),
    getDatabase().collection("reviews").aggregate<{ averageRating: number; reviewCount: number }>([
      { $group: { _id: null, averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
      { $project: { _id: 0, averageRating: { $round: ["$averageRating", 2] }, reviewCount: 1 } },
    ]).toArray(),
    getDatabase().collection("users").countDocuments({ role: "PATIENT" }),
    getDatabase().collection("doctors").countDocuments({ verificationStatus: "APPROVED" }),
  ]);
  sendResponse(res, 200, {
    success: true,
    message: "Operator analytics retrieved",
    data: {
      totalAppointments,
      appointmentsByStatus: statusCounts,
      monthlyAppointmentVolume: monthlyVolume,
      averageDoctorRating: doctorRatings[0]?.averageRating ?? 0,
      totalReviews: doctorRatings[0]?.reviewCount ?? 0,
      totalPatients: patientCount,
      approvedDoctors: doctorCount,
      revenue: null,
      revenueNote: "Revenue analytics are unavailable because SSLCommerz/payment processing is intentionally not integrated.",
    },
  });
});
