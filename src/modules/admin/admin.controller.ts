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
import { findPaymentsByAppointmentIds } from "../payments/payment.repository.js";
import { reconcilePendingStripePayment } from "../payments/payment.service.js";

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
  if (status && !["BOOKED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(status)) throw new AppError(400, "Invalid appointment status");
  const filter: Filter<AppointmentDocument> = {};
  if (status) filter.status = status as AppointmentDocument["status"];
  const appointments = getDatabase().collection<AppointmentDocument>("appointments");
  let records = await appointments
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  const total = await appointments.countDocuments(filter);

  const paymentRecords = await findPaymentsByAppointmentIds(
    records.map((appointment) => appointment._id)
  );
  const pendingPayments = paymentRecords.filter(
    (payment) => payment.status === "PENDING" && payment.stripeCheckoutSessionId
  );
  if (pendingPayments.length > 0) {
    await Promise.all(pendingPayments.map(reconcilePendingStripePayment));
    records = await appointments
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();
  }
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


type AdminContactMessage = {
  _id: ObjectId;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "NEW" | "IN_REVIEW" | "RESOLVED";
  adminReply: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export const listContactMessages = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["NEW", "IN_REVIEW", "RESOLVED"].includes(status)) throw new AppError(400, "Invalid contact message status");
  const filter: Filter<AdminContactMessage> = {};
  if (status) filter.status = status as AdminContactMessage["status"];
  const messages = getDatabase().collection<AdminContactMessage>("contact_messages");
  const [records, total] = await Promise.all([
    messages.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    messages.countDocuments(filter),
  ]);
  sendResponse(res, 200, {
    success: true,
    message: "Contact messages retrieved",
    data: records.map((item) => ({
      id: item._id.toString(), name: item.name, email: item.email, subject: item.subject,
      message: item.message, status: item.status, adminReply: item.adminReply,
      createdAt: item.createdAt, updatedAt: item.updatedAt,
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

export const updateContactMessage = asyncHandler(async (req: Request, res: Response) => {
  const id = getRouteParam(req.params.id);
  if (!id || !ObjectId.isValid(id)) throw new AppError(400, "Invalid contact message ID");
  const body = req.body as { status?: AdminContactMessage["status"]; adminReply?: string | null };
  const changes: Partial<Pick<AdminContactMessage, "status" | "adminReply">> & { updatedAt: Date } = { updatedAt: new Date() };
  if (body.status !== undefined) changes.status = body.status;
  if (body.adminReply !== undefined) changes.adminReply = body.adminReply;
  const collection = getDatabase().collection<AdminContactMessage>("contact_messages");
  const result = await collection.updateOne({ _id: new ObjectId(id) }, { $set: changes });
  if (!result.matchedCount) throw new AppError(404, "Contact message not found");
  const updated = await collection.findOne({ _id: new ObjectId(id) });
  if (!updated) throw new AppError(404, "Contact message not found");
  sendResponse(res, 200, { success: true, message: "Contact message updated", data: { id, status: updated.status, adminReply: updated.adminReply } });
});
