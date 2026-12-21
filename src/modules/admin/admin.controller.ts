import type { Request, Response } from "express";
import { ObjectId, type Filter } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import { getUsersCollection } from "../users/user.repository.js";
import { getDatabase } from "../../config/database.js";
import type { AppointmentDocument } from "../appointments/appointment.types.js";
import type { UserDocument } from "../users/user.types.js";

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const role = typeof req.query.role === "string" ? req.query.role : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

  if (role && !["PATIENT", "DOCTOR", "ADMIN"].includes(role)) {
    throw new AppError(400, "Invalid role filter");
  }
  if (status && !["ACTIVE", "SUSPENDED"].includes(status)) {
    throw new AppError(400, "Invalid status filter");
  }

  const filter: Filter<UserDocument> = {};
  if (role) filter.role = role as UserDocument["role"];
  if (status) filter.accountStatus = status as UserDocument["accountStatus"];

  const usersCollection = getUsersCollection();
  const [users, total] = await Promise.all([
    usersCollection
      .find(filter, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .toArray(),
    usersCollection.countDocuments(filter),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Users retrieved",
    data: users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = getRouteParam(req.params.id);
  if (!userId || !ObjectId.isValid(userId)) {
    throw new AppError(400, "Invalid user id");
  }
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  if (req.currentUser.id === userId) {
    throw new AppError(400, "You cannot change your own account status");
  }

  const status = (req.body as {
    accountStatus: "ACTIVE" | "SUSPENDED";
  }).accountStatus;

  const result = await getUsersCollection().updateOne(
    { _id: new ObjectId(userId), role: { $ne: "ADMIN" } },
    { $set: { accountStatus: status, updatedAt: new Date() } }
  );

  if (!result.matchedCount) throw new AppError(404, "Non-admin user not found");

  sendResponse(res, 200, {
    success: true,
    message: "User account status updated",
    data: { id: userId, accountStatus: status },
  });
});

export const listAppointments = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

  if (status && !["BOOKED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(status)) {
    throw new AppError(400, "Invalid appointment status");
  }

  const filter: Filter<AppointmentDocument> = {};
  if (status) filter.status = status as AppointmentDocument["status"];

  const appointments = getDatabase().collection<AppointmentDocument>("appointments");
  const [records, total] = await Promise.all([
    appointments
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .toArray(),
    appointments.countDocuments(filter),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Appointments retrieved for administration",
    data: records.map((appointment) => ({
      id: appointment._id.toString(),
      patientId: appointment.patientId.toString(),
      doctorId: appointment.doctorId.toString(),
      slotId: appointment.slotId.toString(),
      clinicId: appointment.clinicId.toString(),
      startAt: appointment.startAt,
      endAt: appointment.endAt,
      consultationFee: appointment.consultationFee,
      consultationMode: appointment.consultationMode ?? "IN_PERSON",
      status: appointment.status,
      paymentStatus: appointment.paymentStatus,
      createdAt: appointment.createdAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});


export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  const userId = getRouteParam(req.params.id);
  if (!userId || !ObjectId.isValid(userId)) {
    throw new AppError(400, "Invalid user id");
  }
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  if (req.currentUser.id === userId) {
    throw new AppError(400, "You cannot change your own role");
  }

  const role = (req.body as { role: "PATIENT" | "DOCTOR" }).role;
  const users = getUsersCollection();
  const result = await users.updateOne(
    { _id: new ObjectId(userId), role: { $ne: "ADMIN" } },
    { $set: { role, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new AppError(404, "Non-admin user not found");

  const user = await users.findOne(
    { _id: new ObjectId(userId) },
    { projection: { passwordHash: 0 } }
  );
  if (!user) throw new AppError(404, "User not found");

  sendResponse(res, 200, {
    success: true,
    message: "User role updated",
    data: { id: user._id.toString(), name: user.name, role: user.role },
  });
});
