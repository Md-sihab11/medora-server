import type { Request, Response } from "express";
import { getDatabase } from "../../config/database.js";
import { sendResponse } from "../../lib/api-response.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError } from "../../application/errors/app-error.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";

type AnalyticsPeriod = "7d" | "30d" | "90d" | "12m" | "all";
interface RevenueByCurrency { currency: string; grossPaid: number; successfulPayments: number; }

const getDateRange = (req: Request): { from: Date | null; to: Date; period: AnalyticsPeriod | "custom" } => {
  const periodValue = typeof req.query.period === "string" ? req.query.period : "30d";
  const allowed: AnalyticsPeriod[] = ["7d", "30d", "90d", "12m", "all"];
  const fromValue = typeof req.query.from === "string" ? req.query.from : undefined;
  const toValue = typeof req.query.to === "string" ? req.query.to : undefined;
  if (fromValue || toValue) {
    if (!fromValue || !toValue) throw new AppError(400, "Both from and to dates are required");
    const from = new Date(fromValue), to = new Date(toValue);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new AppError(400, "Invalid date range");
    to.setHours(23, 59, 59, 999);
    if (from >= to) throw new AppError(400, "Invalid date range");
    return { from, to, period: "custom" };
  }
  if (!allowed.includes(periodValue as AnalyticsPeriod)) throw new AppError(400, "Invalid analytics period");
  const period = periodValue as AnalyticsPeriod, to = new Date();
  if (period === "all") return { from: null, to, period };
  const from = new Date(to);
  if (period === "12m") from.setMonth(from.getMonth() - 12);
  else from.setDate(from.getDate() - ({ "7d": 7, "30d": 30, "90d": 90 } as const)[period]);
  return { from, to, period };
};

export const getOperatorAnalytics = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const db = getDatabase(), appointments = db.collection("appointments");
  const { from, to, period } = getDateRange(req);
  const doctor = req.currentUser.role === "DOCTOR" ? await ensureApprovedDoctor(req.currentUser.id) : null;
  const doctorFilter = doctor ? { doctorId: doctor._id } : {};
  const dateFilter = { ...(from ? { createdAt: { $gte: from, $lte: to } } : {}), ...doctorFilter };
  const reviewFilter = { ...(from ? { createdAt: { $gte: from, $lte: to } } : {}), ...(doctor ? { doctorId: doctor._id } : {}) };
  const paymentDateFilter = from ? { paidAt: { $gte: from, $lte: to } } : {};
  const trendFormat = ["7d", "30d", "90d"].includes(period) ? "%Y-%m-%d" : "%Y-%m";

  const [totalAppointments,statusCounts,trend,monthly,byDepartment,topDoctors,doctorRatings,overallRating,patientCount,doctorCount,revenue] = await Promise.all([
    appointments.countDocuments(dateFilter),
    appointments.aggregate([{ $match: dateFilter },{ $group: { _id: "$status", count: { $sum: 1 } } },{ $sort: { count: -1 } }]).toArray(),
    appointments.aggregate([{ $match: dateFilter },{ $group: { _id: { $dateToString: { format: trendFormat, date: "$createdAt" } }, count: { $sum: 1 } } },{ $project: { _id: 0, date: "$_id", count: 1 } },{ $sort: { date: 1 } }]).toArray(),
    appointments.aggregate([{ $match: dateFilter },{ $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },{ $project: { _id: 0, month: "$_id", appointmentCount: "$count" } },{ $sort: { month: 1 } }]).toArray(),
    appointments.aggregate([
      { $match: dateFilter },{ $lookup: { from: "doctors", localField: "doctorId", foreignField: "_id", as: "doctor" } },{ $unwind: "$doctor" },
      { $group: { _id: "$doctor.departmentId", appointmentCount: { $sum: 1 } } },
      { $lookup: { from: "departments", localField: "_id", foreignField: "_id", as: "department" } },
      { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, departmentId: { $toString: "$_id" }, departmentName: { $ifNull: ["$department.name", "Unknown department"] }, appointmentCount: 1 } },
      { $sort: { appointmentCount: -1 } },
    ]).toArray(),
    appointments.aggregate([
      { $match: dateFilter },{ $group: { _id: "$doctorId", appointmentCount: { $sum: 1 }, completedAppointments: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } } } },
      { $lookup: { from: "doctors", localField: "_id", foreignField: "_id", as: "doctor" } },{ $unwind: "$doctor" },
      { $lookup: { from: "users", localField: "doctor.userId", foreignField: "_id", as: "user" } },{ $unwind: "$user" },
      { $project: { _id: 0, doctorId: { $toString: "$_id" }, doctorName: "$user.name", appointmentCount: 1, completedAppointments: 1 } },
      { $sort: { appointmentCount: -1 } },{ $limit: 5 },
    ]).toArray(),
    db.collection("reviews").aggregate([
      { $match: reviewFilter },{ $group: { _id: "$doctorId", averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
      { $lookup: { from: "doctors", localField: "_id", foreignField: "_id", as: "doctor" } },{ $unwind: "$doctor" },
      { $lookup: { from: "users", localField: "doctor.userId", foreignField: "_id", as: "user" } },{ $unwind: "$user" },
      { $project: { _id: 0, doctorId: { $toString: "$_id" }, doctorName: "$user.name", averageRating: { $round: ["$averageRating", 2] }, reviewCount: 1 } },
      { $sort: { averageRating: -1 } },
    ]).toArray(),
    db.collection("reviews").aggregate([{ $match: reviewFilter },{ $group: { _id: null, averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },{ $project: { _id: 0, averageRating: { $round: ["$averageRating", 2] }, reviewCount: 1 } }]).toArray(),
    doctor ? appointments.distinct("patientId", dateFilter).then((ids) => ids.length) : db.collection("users").countDocuments({ role: "PATIENT" }),
    doctor ? Promise.resolve(1) : db.collection("doctors").countDocuments({ verificationStatus: "APPROVED" }),
    db.collection("payments").aggregate<RevenueByCurrency>([
      { $match: { status: "SUCCEEDED", ...paymentDateFilter } },
      { $lookup: { from: "appointments", localField: "appointmentId", foreignField: "_id", as: "appointment" } },{ $unwind: "$appointment" },
      ...(doctor ? [{ $match: { "appointment.doctorId": doctor._id } }] : []),
      { $group: { _id: "$currency", grossPaid: { $sum: "$amount" }, successfulPayments: { $sum: 1 } } },
      { $project: { _id: 0, currency: "$_id", grossPaid: { $round: ["$grossPaid", 2] }, successfulPayments: 1 } },{ $sort: { currency: 1 } },
    ]).toArray(),
  ]);

  const averageRating=overallRating[0]?.averageRating ?? 0, totalReviews=overallRating[0]?.reviewCount ?? 0;
  const bdtRevenue=revenue.find((item)=>item.currency==="bdt")?.grossPaid ?? 0;
  sendResponse(res,200,{success:true,message:"Operator analytics retrieved",data:{
    scope:doctor?"DOCTOR":"PLATFORM",filters:{period,from,to},
    overview:{totalAppointments,totalPatients:patientCount,approvedDoctors:doctorCount,averageDoctorRating:averageRating,totalReviews},
    appointments:{byStatus:statusCounts,trend,monthlyVolume:monthly,byDepartment,topDoctors},
    doctorRatings,
    revenue:{total:bdtRevenue,currency:"BDT",byCurrency:revenue,note:"Revenue represents gross successful payment volume. Refunds, Stripe fees, taxes, and doctor payouts are not deducted."},
  }});
});
