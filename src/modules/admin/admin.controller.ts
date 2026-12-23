import type { Request, Response } from "express";
import { ObjectId, type Filter } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { getUsersCollection } from "../users/user.repository.js";
import { findDoctorByUserId } from "../doctors/doctor.repository.js";
import { getDatabase } from "../../config/database.js";
import type { AppointmentDocument } from "../appointments/appointment.types.js";
import type { UserDocument } from "../users/user.types.js";

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const role = typeof req.query.role === "string" ? req.query.role : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (role && !["PATIENT", "DOCTOR", "ADMIN"].includes(role)) throw new AppError(400, "Invalid role filter");
  if (status && !["ACTIVE", "SUSPENDED"].includes(status)) throw new AppError(400, "Invalid status filter");
  const filter: Filter<UserDocument> = {};
  if (role) filter.role = role as UserDocument["role"];
  if (status) filter.accountStatus = status as UserDocument["accountStatus"];
  const users = await getUsersCollection().find(filter, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray();
  const total = await getUsersCollection().countDocuments(filter);
  sendResponse(res, 200, { success: true, message: "Users retrieved", data: users.map((u) => ({ id: u._id.toString(), name: u.name, email: u.email, role: u.role, accountStatus: u.accountStatus, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt })), meta: { page, limit, total, pages: Math.ceil(total / limit) } });
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = getRouteParam(req.params.id);
  if (!userId || !ObjectId.isValid(userId)) throw new AppError(400, "Invalid user id");
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  if (req.currentUser.id === userId) throw new AppError(400, "You cannot change your own account status");
  const status = (req.body as { accountStatus: "ACTIVE" | "SUSPENDED" }).accountStatus;
  const result = await getUsersCollection().updateOne({ _id: new ObjectId(userId), role: { $ne: "ADMIN" } }, { $set: { accountStatus: status, updatedAt: new Date() } });
  if (!result.matchedCount) throw new AppError(404, "Non-admin user not found");
  sendResponse(res, 200, { success: true, message: "User account status updated", data: { id: userId, accountStatus: status } });
});

export const listAppointments = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["BOOKED", "COMPLETED", "CANCELLED"].includes(status)) throw new AppError(400, "Invalid appointment status");
  const filter: Filter<AppointmentDocument> = {};
  if (status) filter.status = status as AppointmentDocument["status"];
  const appointments = getDatabase().collection<AppointmentDocument>("appointments");
  const [records, total] = await Promise.all([
    appointments.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    appointments.countDocuments(filter),
  ]);
  sendResponse(res, 200, {
    success: true,
    message: "Appointments retrieved for administration",
    data: records.map((a) => ({
      id: a._id.toString(), patientId: a.patientId.toString(), doctorId: a.doctorId.toString(),
      slotId: a.slotId.toString(), clinicId: a.clinicId.toString(),
      startAt: a.startAt, endAt: a.endAt, status: a.status,
      paymentStatus: a.paymentStatus, createdAt: a.createdAt,
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});


export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  const userId = getRouteParam(req.params.id);
  if (!userId || !ObjectId.isValid(userId)) throw new AppError(400, "Invalid user id");
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  if (req.currentUser.id === userId) throw new AppError(400, "You cannot change your own role");
  const role = (req.body as { role: "PATIENT" | "DOCTOR" }).role;
  if (role === "DOCTOR") {
    const doctor = await findDoctorByUserId(new ObjectId(userId));
    if (!doctor || doctor.verificationStatus !== "APPROVED") {
      throw new AppError(409, "Only an approved specialist can be assigned the Doctor role");
    }
  }
  const result = await getUsersCollection().updateOne(
    { _id: new ObjectId(userId), role: { $ne: "ADMIN" } },
    { $set: { role, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new AppError(404, "Non-admin user not found");
  sendResponse(res, 200, { success: true, message: "User role updated", data: { id: userId, role } });
});
