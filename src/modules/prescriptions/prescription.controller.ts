import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { findAppointmentById } from "../appointments/appointment.repository.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { findPrescriptionByAppointment, insertPrescription, listPrescriptionsForPatient } from "./prescription.repository.js";
import type { PrescriptionDocument } from "./prescription.types.js";

export const createPrescription = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const input = req.body as { appointmentId: string; diagnosisNotes: string; medicines: Array<{ name: string; dosage: string; frequency: string; duration: string; instructions: string }>; advice: string };
  const appointmentId = new ObjectId(input.appointmentId);
  const appointment = await findAppointmentById(appointmentId);
  if (!appointment || !appointment.doctorId.equals(doctor._id)) throw new AppError(404, "Doctor appointment not found");
  if (appointment.status !== "COMPLETED") throw new AppError(409, "Prescription can be created only for completed appointments");
  if (await findPrescriptionByAppointment(appointmentId)) throw new AppError(409, "A prescription already exists for this appointment");
  const now = new Date();
  let prescription: PrescriptionDocument;
  try {
    prescription = await insertPrescription({ appointmentId, patientId: appointment.patientId, doctorId: doctor._id, diagnosisNotes: input.diagnosisNotes, medicines: input.medicines, advice: input.advice, createdAt: now, updatedAt: now });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new AppError(409, "A prescription already exists for this appointment");
    throw error;
  }
  sendResponse(res, 201, { success: true, message: "Prescription created", data: { id: prescription._id.toString(), appointmentId: prescription.appointmentId.toString(), createdAt: prescription.createdAt } });
});

export const getMyPrescriptions = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const records = await listPrescriptionsForPatient(new ObjectId(req.currentUser.id));
  sendResponse(res, 200, { success: true, message: "Prescriptions retrieved", data: records.map((p) => ({ id: p._id.toString(), appointmentId: p.appointmentId.toString(), diagnosisNotes: p.diagnosisNotes, medicines: p.medicines, advice: p.advice, createdAt: p.createdAt })) });
});
