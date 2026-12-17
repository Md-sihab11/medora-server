import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { getSlotsCollection } from "../availability/availability.repository.js";
import { findAppointmentById, insertAppointment, listDoctorAppointments, listPatientAppointments, updateAppointmentStatus } from "./appointment.repository.js";

export const bookAppointment = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const slotId = new ObjectId(req.body.slotId as string);
  const slot = await getSlotsCollection().findOneAndUpdate(
    { _id: slotId, status: "AVAILABLE", startAt: { $gt: new Date() } },
    { $set: { status: "BOOKED", updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!slot) throw new AppError(409, "This slot is no longer available");
  try {
    const now = new Date();
    const appointment = await insertAppointment({
      patientId: new ObjectId(req.currentUser.id), doctorId: slot.doctorId, slotId: slot._id,
      clinicId: slot.clinicId, startAt: slot.startAt, endAt: slot.endAt,
      reason: req.body.reason as string, status: "BOOKED", paymentStatus: "NOT_INTEGRATED",
      createdAt: now, updatedAt: now,
    });
    sendResponse(res, 201, { success: true, message: "Appointment booked. Payment integration is not enabled.", data: { id: appointment._id.toString(), status: appointment.status, paymentStatus: appointment.paymentStatus, startAt: appointment.startAt, endAt: appointment.endAt } });
  } catch (error) {
    await getSlotsCollection().updateOne({ _id: slot._id, status: "BOOKED" }, { $set: { status: "AVAILABLE", updatedAt: new Date() } });
    throw error;
  }
});

export const getMyAppointments = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const patientId = new ObjectId(req.currentUser.id);
  const records = req.currentUser.role === "DOCTOR"
    ? await listDoctorAppointments((await ensureApprovedDoctor(req.currentUser.id))._id)
    : await listPatientAppointments(patientId);
  sendResponse(res, 200, { success: true, message: "Appointments retrieved", data: records.map((a) => ({ id: a._id.toString(), doctorId: a.doctorId.toString(), patientId: a.patientId.toString(), slotId: a.slotId.toString(), clinicId: a.clinicId.toString(), startAt: a.startAt, endAt: a.endAt, reason: a.reason, status: a.status, paymentStatus: a.paymentStatus })) });
});

export const changeAppointmentStatus = asyncHandler(async (req: Request, res: Response) => {
  const appointmentId = getRouteParam(req.params.id);\n  if (!req.currentUser || !appointmentId || !ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment request");
  const appointment = await findAppointmentById(new ObjectId(appointmentId));
  if (!appointment) throw new AppError(404, "Appointment not found");
  const status = (req.body as { status: "COMPLETED" | "CANCELLED" }).status;
  if (req.currentUser.role === "DOCTOR") {
    const doctor = await ensureApprovedDoctor(req.currentUser.id);
    if (!appointment.doctorId.equals(doctor._id)) throw new AppError(403, "You cannot update this appointment");
  } else if (req.currentUser.role === "PATIENT") {
    if (status !== "CANCELLED" || !appointment.patientId.equals(new ObjectId(req.currentUser.id))) throw new AppError(403, "Patients may only cancel their own appointments");
  } else {
    throw new AppError(403, "You cannot update this appointment");
  }
  if (appointment.status !== "BOOKED") throw new AppError(409, "Only booked appointments can be updated");
  if (req.currentUser.role === "PATIENT" && appointment.startAt <= new Date()) throw new AppError(409, "This appointment can no longer be cancelled");
  if (req.currentUser.role === "DOCTOR" && status === "COMPLETED" && appointment.endAt > new Date()) throw new AppError(409, "An appointment can be completed only after its scheduled end time");
  const updated = await updateAppointmentStatus(appointment._id, status);
  if (!updated) throw new AppError(409, "Appointment status changed by another request");
  if (status === "CANCELLED") await getSlotsCollection().updateOne({ _id: appointment.slotId, status: "BOOKED" }, { $set: { status: "AVAILABLE", updatedAt: new Date() } });
  sendResponse(res, 200, { success: true, message: "Appointment updated", data: { id: updated?._id.toString(), status: updated?.status } });
});
