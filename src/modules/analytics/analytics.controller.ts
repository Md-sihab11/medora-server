
import type { Request, Response } from "express";
import { getDatabase } from "../../config/database.js";
import { sendResponse } from "../../lib/api-response.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError } from "../../application/errors/app-error.js";

type AnalyticsPeriod = "7d" | "30d" | "90d" | "12m" | "all";

interface RevenueByCurrency {
  currency: string;
  grossPaid: number;
  successfulPayments: number;
}

const getDateRange = (req: Request): {
  from: Date | null;
  to: Date;
  period: AnalyticsPeriod | "custom";
} => {
  const periodValue =
    typeof req.query.period === "string"
      ? req.query.period
      : "30d";

  const allowedPeriods: AnalyticsPeriod[] = [
    "7d",
    "30d",
    "90d",
    "12m",
    "all",
  ];

  const fromValue =
    typeof req.query.from === "string"
      ? req.query.from
      : undefined;

  const toValue =
    typeof req.query.to === "string"
      ? req.query.to
      : undefined;

  if (fromValue || toValue) {
    if (!fromValue || !toValue) {
      throw new AppError(400, "Both from and to dates are required");
    }

    const from = new Date(fromValue);
    const to = new Date(toValue);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new AppError(400, "Invalid date range");
    }

    to.setHours(23, 59, 59, 999);

    if (from >= to) {
      throw new AppError(400, "Invalid date range");
    }

    return { from, to, period: "custom" };
  }

  if (!allowedPeriods.includes(periodValue as AnalyticsPeriod)) {
    throw new AppError(400, "Invalid analytics period");
  }

  const period = periodValue as AnalyticsPeriod;
  const to = new Date();

  if (period === "all") {
    return { from: null, to, period };
  }

  const days: Record<Exclude<AnalyticsPeriod, "all" | "12m">, number> = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
  };

  const from = new Date(to);

  if (period === "12m") {
    from.setMonth(from.getMonth() - 12);
  } else {
    from.setDate(from.getDate() - days[period]);
  }

  return { from, to, period };
};

export const getOperatorAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const database = getDatabase();
    const appointments = database.collection("appointments");

    const { from, to, period } = getDateRange(req);

    const dateFilter = from
      ? {
        createdAt: {
          $gte: from,
          $lte: to,
        },
      }
      : {};

    // Revenue is grouped by when the payment actually succeeded,
    // not when the pending payment record was first created.
    const paymentDateFilter = from
      ? {
        paidAt: {
          $gte: from,
          $lte: to,
        },
      }
      : {};

    const trendFormat =
      period === "7d" || period === "30d" || period === "90d"
        ? "%Y-%m-%d"
        : "%Y-%m";

    const [
      totalAppointments,
      statusCounts,
      appointmentTrend,
      departmentStats,
      topDoctors,
      doctorRatings,
      patientCount,
      doctorCount,
      grossRevenue,
    ] = await Promise.all([
      appointments.countDocuments(dateFilter),

      appointments
        .aggregate<{ _id: string; count: number }>([
          { $match: dateFilter },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ])
        .toArray(),

      appointments
        .aggregate<{ date: string; count: number }>([
          { $match: dateFilter },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: trendFormat,
                  date: "$createdAt",
                },
              },
              count: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              date: "$_id",
              count: 1,
            },
          },
          { $sort: { date: 1 } },
        ])
        .toArray(),

      appointments
        .aggregate<{
          departmentId: string;
          departmentName: string;
          appointmentCount: number;
        }>([
          { $match: dateFilter },
          {
            $lookup: {
              from: "doctors",
              localField: "doctorId",
              foreignField: "_id",
              as: "doctor",
            },
          },
          { $unwind: "$doctor" },
          {
            $group: {
              _id: "$doctor.departmentId",
              appointmentCount: { $sum: 1 },
            },
          },
          {
            $lookup: {
              from: "departments",
              localField: "_id",
              foreignField: "_id",
              as: "department",
            },
          },
          {
            $unwind: {
              path: "$department",
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $project: {
              _id: 0,
              departmentId: { $toString: "$_id" },
              departmentName: {
                $ifNull: ["$department.name", "Unknown department"],
              },
              appointmentCount: 1,
            },
          },
          { $sort: { appointmentCount: -1 } },
        ])
        .toArray(),

      appointments
        .aggregate<{
          doctorId: string;
          doctorName: string;
          appointmentCount: number;
          completedAppointments: number;
        }>([
          { $match: dateFilter },
          {
            $group: {
              _id: "$doctorId",
              appointmentCount: { $sum: 1 },
              completedAppointments: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "COMPLETED"] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          {
            $lookup: {
              from: "doctors",
              localField: "_id",
              foreignField: "_id",
              as: "doctor",
            },
          },
          { $unwind: "$doctor" },
          {
            $lookup: {
              from: "users",
              localField: "doctor.userId",
              foreignField: "_id",
              as: "user",
            },
          },
          { $unwind: "$user" },
          {
            $project: {
              _id: 0,
              doctorId: { $toString: "$_id" },
              doctorName: "$user.name",
              appointmentCount: 1,
              completedAppointments: 1,
            },
          },
          { $sort: { appointmentCount: -1 } },
          { $limit: 5 },
        ])
        .toArray(),

      database
        .collection("reviews")
        .aggregate<{
          averageRating: number;
          reviewCount: number;
        }>([
          ...(from ? [{ $match: { createdAt: { $gte: from, $lte: to } } }] : []),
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
              averageRating: {
                $round: ["$averageRating", 2],
              },
              reviewCount: 1,
            },
          },
        ])
        .toArray(),

      database.collection("users").countDocuments({
        role: "PATIENT",
      }),

      database.collection("doctors").countDocuments({
        verificationStatus: "APPROVED",
      }),

      database
        .collection("payments")
        .aggregate<RevenueByCurrency>([
          {
            $match: {
              status: "SUCCEEDED",
              ...paymentDateFilter,
            },
          },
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
      grossRevenue.find((item) => item.currency === "bdt")
        ?.grossPaid ?? 0;

    const averageRating =
      doctorRatings[0]?.averageRating ?? 0;

    const totalReviews =
      doctorRatings[0]?.reviewCount ?? 0;

    sendResponse(res, 200, {
      success: true,
      message: "Operator analytics retrieved",
      data: {
        filters: {
          period,
          from,
          to,
        },

        overview: {
          totalAppointments,
          totalPatients: patientCount,
          approvedDoctors: doctorCount,
          averageDoctorRating: averageRating,
          totalReviews,
        },

        appointments: {
          byStatus: statusCounts,
          trend: appointmentTrend,
          byDepartment: departmentStats,
          topDoctors,
        },

        revenue: {
          total: bdtRevenue,
          currency: "BDT",
          byCurrency: grossRevenue,
          note:
            "Revenue represents gross successful payment volume. Refunds, Stripe fees, taxes, and doctor payouts are not deducted.",
        },
      },
    });
  }
);
