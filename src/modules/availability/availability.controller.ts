import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { insertSlot, listAvailableSlots, listDoctorSlots } from "./availability.repository.js";

export const createDoctorSlot = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const clinicId = new ObjectId(req.body.clinicId as string);
  const clinic = await getClinicsCollection().findOne({ _id: clinicId, isActive: true });
  if (!clinic || !doctor.clinicIds.some((id) => id.equals(clinicId))) throw new AppError(400, "Clinic is not assigned to this doctor");
  const startAt = new Date(req.body.startAt as string);
  const endAt = new Date(req.body.endAt as string);
  if (startAt <= new Date() || endAt.getTime() - startAt.getTime() < 15 * 60 * 1000 || endAt.getTime() - startAt.getTime() > 4 * 60 * 60 * 1000) throw new AppError(400, "Slot must be in the future and between 15 minutes and 4 hours");
  const overlapping = await (await import("./availability.repository.js")).getSlotsCollection().findOne({ doctorId: doctor._id, startAt: { $lt: endAt }, endAt: { $gt: startAt } });
  if (overlapping) throw new AppError(409, "This slot overlaps an existing doctor slot");
  try {
    const now = new Date();
    const slot = await insertSlot({ doctorId: doctor._id, clinicId, startAt, endAt, status: "AVAILABLE", createdAt: now, updatedAt: now });
    sendResponse(res, 201, { success: true, message: "Availability slot created", data: { id: slot._id.toString(), startAt, endAt, status: slot.status } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new AppError(409, "A slot already exists at this start time");
    throw error;
  }
});

export const getDoctorSlots = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const slots = await listDoctorSlots(doctor._id);
  sendResponse(res, 200, { success: true, message: "Doctor slots retrieved", data: slots.map((slot) => ({ id: slot._id.toString(), clinicId: slot.clinicId.toString(), startAt: slot.startAt, endAt: slot.endAt, status: slot.status })) });
});

export const searchAvailableSlots = asyncHandler(async (req: Request, res: Response) => {
  const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId : undefined;
  const clinicId = typeof req.query.clinicId === "string" ? req.query.clinicId : undefined;
  if ((doctorId && !ObjectId.isValid(doctorId)) || (clinicId && !ObjectId.isValid(clinicId))) throw new AppError(400, "Invalid filter id");
  const from = typeof req.query.from === "string" ? new Date(req.query.from) : new Date();
  const to = typeof req.query.to === "string" ? new Date(req.query.to) : new Date(Date.now() + 30 * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw new AppError(400, "Invalid date range");
  const filter: { doctorId?: ObjectId; clinicId?: ObjectId; from: Date; to: Date } = { from, to };
  if (doctorId) filter.doctorId = new ObjectId(doctorId);
  if (clinicId) filter.clinicId = new ObjectId(clinicId);
  const slots = await listAvailableSlots(filter);
  sendResponse(res, 200, { success: true, message: "Available slots retrieved", data: slots.map((slot) => ({ id: slot._id.toString(), doctorId: slot.doctorId.toString(), clinicId: slot.clinicId.toString(), startAt: slot.startAt, endAt: slot.endAt })) });
});
