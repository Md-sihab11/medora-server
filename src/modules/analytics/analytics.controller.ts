import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";

interface RevenueByCurrency {
  currency: string;
  grossPaid: number;
  successfulPayments: number;
}

interface DoctorRatingSummary {
  doctorId: string;
  doctorName?: string;
  averageRating: number;
  reviewCount: number;
}

export const getOperatorAnalytics = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");

  const database = getDatabase();
  const appointments = database.collection("appointments");
  const isAdmin = req.currentUser.role === "ADMIN";
  const doctor = isAdmin ? null : await ensureApprovedDoctor(req.currentUser.id);
  const appointmentMatch = doctor ? { doctorId: doctor._id } : {};
  const dateFloor = new Date(
    new Date().getFullYear(),
    new Date().getMonth() - 11,
    1
  );

  const [
    totalAppointments,
    activeAppointments,
    statusCounts,
    monthlyVolume,
    ratingSummary,
    patientSummary,
    doctorCount,
    grossRevenue,
    topSpecialties,
  ] = await Promise.all([
    appointments.countDocuments(appointmentMatch),
    appointments.countDocuments({
      ...appointmentMatch,
      status: { $in: ["BOOKED", "IN_PROGRESS"] },
    }),
    appointments.aggregate<{ _id: string; count: number }>([
      { $match: appointmentMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { _id: 1, count: 1 } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    appointments.aggregate<{ month: string; count: number }>([
      {
        $match: {
          ...appointmentMatch,
          createdAt: { $gte: dateFloor },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m", date: "$createdAt" },
          },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, month: "$_id", count: 1 } },
      { $sort: { month: 1 } },
    ]).toArray(),
    database.collection("reviews").aggregate<DoctorRatingSummary>([
      ...(doctor ? [{ $match: { doctorId: doctor._id } }] : []),
      {
        $group: {
          _id: "$doctorId",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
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
      { $unwind: { path: "$doctor", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "users",
          localField: "doctor.userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          doctorId: { $toString: "$_id" },
          doctorName: "$user.name",
          averageRating: { $round: ["$averageRating", 2] },
          reviewCount: 1,
        },
      },
      { $sort: { averageRating: -1, reviewCount: -1 } },
      { $limit: isAdmin ? 10 : 1 },
    ]).toArray(),
    doctor
      ? appointments.aggregate<{ totalPatients: number }>([
          { $match: appointmentMatch },
          { $group: { _id: "$patientId" } },
          { $count: "totalPatients" },
        ]).toArray()
      : Promise.resolve([] as { totalPatients: number }[]),
    doctor
      ? Promise.resolve(1)
      : database.collection("doctors").countDocuments({
          verificationStatus: "APPROVED",
        }),
    database.collection("payments").aggregate<RevenueByCurrency>([
      { $match: { status: "SUCCEEDED" } },
      {
        $lookup: {
          from: "appointments",
          localField: "appointmentId",
          foreignField: "_id",
          as: "appointment",
        },
      },
      { $unwind: "$appointment" },
      ...(doctor ? [{ $match: { "appointment.doctorId": doctor._id } }] : []),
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
    ]).toArray(),
    isAdmin
      ? database.collection("doctors").aggregate([
          { $match: { verificationStatus: "APPROVED" } },
          { $group: { _id: "$departmentId", specialistCount: { $sum: 1 } } },
          {
            $lookup: {
              from: "departments",
              localField: "_id",
              foreignField: "_id",
              as: "department",
            },
          },
          { $unwind: "$department" },
          {
            $project: {
              _id: 0,
              departmentId: { $toString: "$_id" },
              name: "$department.name",
              specialistCount: 1,
            },
          },
          { $sort: { specialistCount: -1, name: 1 } },
          { $limit: 5 },
        ]).toArray()
      : Promise.resolve([]),
  ]);

  const revenueBDT = grossRevenue.find((item) => item.currency === "bdt")?.grossPaid ?? 0;
  const globalPatientCount = isAdmin
    ? await database.collection("users").countDocuments({ role: "PATIENT" })
    : (patientSummary[0]?.totalPatients ?? 0);

  sendResponse(res, 200, {
    success: true,
    message: "Operator analytics retrieved",
    data: {
      scope: isAdmin ? "PLATFORM" : "DOCTOR",
      ...(doctor ? { doctorId: doctor._id.toString() } : {}),
      totalAppointments,
      activeAppointments,
      appointmentsByStatus: statusCounts,
      monthlyAppointmentVolume: monthlyVolume,
      averageDoctorRating: ratingSummary[0]?.averageRating ?? 0,
      totalReviews: ratingSummary[0]?.reviewCount ?? 0,
      doctorRatings: ratingSummary,
      totalPatients: globalPatientCount,
      approvedDoctors: doctorCount,
      revenue: revenueBDT,
      revenueCurrency: "BDT",
      grossRevenueByCurrency: grossRevenue,
      topSpecialties,
      revenueNote:
        "Revenue is gross successfully captured payment volume. Refunds, gateway fees, taxes and doctor payouts are not deducted.",
    },
  });
});
