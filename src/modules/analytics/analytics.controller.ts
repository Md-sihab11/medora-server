import type { Request, Response } from "express";
import { getDatabase } from "../../config/database.js";
import { sendResponse } from "../../lib/api-response.js";
import { asyncHandler } from "../../lib/async-handler.js";

interface RevenueByCurrency {
  currency: string;
  grossPaid: number;
  successfulPayments: number;
}

export const getOperatorAnalytics = asyncHandler(
  async (_req: Request, res: Response) => {
    const database = getDatabase();
    const appointments = database.collection("appointments");

    const [
      totalAppointments,
      statusCounts,
      monthlyVolume,
      doctorRatings,
      patientCount,
      doctorCount,
      grossRevenue,
    ] = await Promise.all([
      appointments.countDocuments(),
      appointments
        .aggregate<{ _id: string; count: number }>([
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $project: { _id: 1, count: 1 } },
        ])
        .toArray(),
      appointments
        .aggregate<{ month: string; count: number }>([
          {
            $match: {
              createdAt: {
                $gte: new Date(
                  new Date().getFullYear(),
                  new Date().getMonth() - 11,
                  1
                ),
              },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                },
              },
              count: { $sum: 1 },
            },
          },
          { $project: { _id: 0, month: "$_id", count: 1 } },
          { $sort: { month: 1 } },
        ])
        .toArray(),
      database
        .collection("reviews")
        .aggregate<{ averageRating: number; reviewCount: number }>([
          {
            $group: {
              _id: null,
              averageRating: { $avg: "$rating" },
              reviewCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              averageRating: { $round: ["$averageRating", 2] },
              reviewCount: 1,
            },
          },
        ])
        .toArray(),
      database.collection("users").countDocuments({ role: "PATIENT" }),
      database
        .collection("doctors")
        .countDocuments({ verificationStatus: "APPROVED" }),
      database
        .collection("payments")
        .aggregate<RevenueByCurrency>([
          { $match: { status: "SUCCEEDED" } },
          {
            $group: {
              _id: "$currency",
              grossPaid: { $sum: "$amount" },
              successfulPayments: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              currency: "$_id",
              grossPaid: { $round: ["$grossPaid", 2] },
              successfulPayments: 1,
            },
          },
          { $sort: { currency: 1 } },
        ])
        .toArray(),
    ]);

    const bdtRevenue =
      grossRevenue.find((item) => item.currency === "bdt")?.grossPaid ?? 0;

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
        revenue: bdtRevenue,
        revenueCurrency: "BDT",
        grossRevenueByCurrency: grossRevenue,
        revenueNote:
          "Revenue is gross successfully captured payment volume. Refunds, Stripe fees, taxes, and doctor payouts are not deducted.",
      },
    });
  }
);
