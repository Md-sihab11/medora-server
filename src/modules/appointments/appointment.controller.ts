import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { getSlotsCollection } from "../availability/availability.repository.js";
import { findDoctorById } from "../doctors/doctor.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import type { AppointmentDocument } from "./appointment.types.js";
import { findPaymentsByAppointmentIds } from "../payments/payment.repository.js";
import { reconcilePendingStripePayment } from "../payments/payment.service.js";
import {
  findAppointmentById,
  insertAppointment,
  listDoctorAppointments,
  listPatientAppointments,
  updateAppointmentAttendance,
  updateAppointmentConsultationNotes,
  updateAppointmentStatus,
} from "./appointment.repository.js";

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
    const doctor = await findDoctorById(slot.doctorId);
    if (!doctor || doctor.verificationStatus !== "APPROVED") throw new AppError(409, "Doctor is not available for booking");
    const now = new Date();
    const appointment = await insertAppointment({
      patientId: new ObjectId(req.currentUser.id),
      doctorId: slot.doctorId,
      slotId: slot._id,
      clinicId: slot.clinicId,
      startAt: slot.startAt,
      endAt: slot.endAt,
      reason: req.body.reason as string,
      consultationFee: slot.consultationFee ?? doctor.consultationFee,
      mode: slot.mode ?? "IN_PERSON",
      status: "BOOKED",
      paymentStatus: "NOT_INTEGRATED",
      attendanceStatus: "NOT_MARKED",
      consultationNotes: null,
      consultationNotesUpdatedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    sendResponse(res, 201, {
      success: true,
      message: "Appointment booked successfully.",
      data: {
        id: appointment._id.toString(),
        status: appointment.status,
        paymentStatus: appointment.paymentStatus,
        consultationFee: appointment.consultationFee,
        mode: appointment.mode,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
      },
    });
  } catch (error) {
    await getSlotsCollection().updateOne({ _id: slot._id, status: "BOOKED" }, { $set: { status: "AVAILABLE", updatedAt: new Date() } });
    throw error;
  }
});

export const getMyAppointments = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const isDoctor = req.currentUser.role === "DOCTOR";
  let records = isDoctor
    ? await listDoctorAppointments((await ensureApprovedDoctor(req.currentUser.id))._id)
    : await listPatientAppointments(new ObjectId(req.currentUser.id));

  // Keep Patient and Doctor appointment dashboards aligned with Stripe even if
  // a webhook is delayed. The service throttles provider checks per payment.
  const paymentRecords = await findPaymentsByAppointmentIds(
    records.map((appointment) => appointment._id)
  );
  const pendingPayments = paymentRecords.filter(
    (payment) => payment.status === "PENDING" && payment.stripeCheckoutSessionId
  );
  if (pendingPayments.length > 0) {
    await Promise.all(pendingPayments.map(reconcilePendingStripePayment));
    records = isDoctor
      ? await listDoctorAppointments((await ensureApprovedDoctor(req.currentUser.id))._id)
      : await listPatientAppointments(new ObjectId(req.currentUser.id));
  }

  const patientIds = [...new Map(records.map((item) => [item.patientId.toString(), item.patientId])).values()];
  const patients = patientIds.length
    ? await getUsersCollection().find({ _id: { $in: patientIds } }, { projection: { name: 1, avatarUrl: 1 } }).toArray()
    : [];
  const patientsById = new Map(patients.map((person) => [person._id.toString(), person]));

  // A doctor who has an active appointment with a patient may review that
  // patient's previous completed visit reasons and consultation notes.
  const historyRecords = isDoctor && patientIds.length
    ? await getDatabase().collection<AppointmentDocument>("appointments")
        .find(
          { patientId: { $in: patientIds }, status: "COMPLETED" },
          { projection: { patientId: 1, doctorId: 1, startAt: 1, reason: 1, consultationNotes: 1, mode: 1 } }
        )
        .sort({ startAt: -1 })
        .limit(200)
        .toArray()
    : [];
  const historyByPatient = new Map<string, Array<Record<string, unknown>>>();
  for (const history of historyRecords) {
    const key = history.patientId.toString();
    const items = historyByPatient.get(key) ?? [];
    if (items.length < 10) items.push({
      appointmentId: history._id.toString(),
      doctorId: history.doctorId.toString(),
      visitAt: history.startAt,
      reason: history.reason,
      consultationNotes: history.consultationNotes ?? null,
      mode: history.mode ?? "IN_PERSON",
    });
    historyByPatient.set(key, items);
  }

  sendResponse(res, 200, {
    success: true,
    message: "Appointments retrieved successfully",
    data: records.map((appointment) => {
      const patient = patientsById.get(appointment.patientId.toString());
      return {
        id: appointment._id.toString(),
        doctorId: appointment.doctorId.toString(),
        patientId: appointment.patientId.toString(),
        patient: patient ? {
          id: patient._id.toString(),
          name: patient.name,
          avatarUrl: patient.avatarUrl ?? null,
          ...(isDoctor ? { history: historyByPatient.get(appointment.patientId.toString()) ?? [] } : {}),
        } : null,
        slotId: appointment.slotId.toString(),
        clinicId: appointment.clinicId.toString(),
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        reason: appointment.reason,
        consultationFee: appointment.consultationFee,
        mode: appointment.mode ?? "IN_PERSON",
        status: appointment.status,
        paymentStatus: appointment.paymentStatus,
        attendanceStatus: appointment.attendanceStatus ?? "NOT_MARKED",
        consultationNotes: appointment.consultationNotes ?? "",
        createdAt: appointment.createdAt,
      };
    }),
  });
});

export const changeAppointmentStatus = asyncHandler(async (req: Request, res: Response) => {
  const appointmentId = getRouteParam(req.params.id);
  if (!req.currentUser || !appointmentId || !ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment request");
  const appointment = await findAppointmentById(new ObjectId(appointmentId));
  if (!appointment) throw new AppError(404, "Appointment not found");
  const status = (req.body as { status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED" }).status;

  if (req.currentUser.role === "DOCTOR") {
    const doctor = await ensureApprovedDoctor(req.currentUser.id);
    if (!appointment.doctorId.equals(doctor._id)) throw new AppError(403, "You cannot update this appointment");
  } else if (req.currentUser.role === "PATIENT") {
    if (status !== "CANCELLED" || !appointment.patientId.equals(new ObjectId(req.currentUser.id))) {
      throw new AppError(403, "Patients may only cancel their own appointments");
    }
  } else {
    throw new AppError(403, "You cannot update this appointment");
  }

  if (status === "IN_PROGRESS") {
    if (req.currentUser.role !== "DOCTOR") throw new AppError(403, "Only the assigned doctor can start an appointment");
    if (appointment.attendanceStatus !== "PRESENT") throw new AppError(409, "Mark the patient as present before starting the consultation");
    if (appointment.paymentStatus === "PENDING") throw new AppError(409, "Wait for payment confirmation before starting the consultation");
    if (appointment.startAt > new Date()) throw new AppError(409, "An appointment can start only at or after its scheduled start time");
  }
  if (status === "COMPLETED") {
    if (req.currentUser.role !== "DOCTOR") throw new AppError(403, "Only the assigned doctor can complete an appointment");
    if (appointment.endAt > new Date()) throw new AppError(409, "An appointment can be completed only after its scheduled end time");
  }
  if (status === "CANCELLED") {
    if (appointment.paymentStatus === "PENDING") throw new AppError(409, "Please wait until the payment attempt is completed or expires");
    if (appointment.paymentStatus === "PAID") throw new AppError(409, "Paid appointments cannot be cancelled until a refund process is available");
    if (req.currentUser.role === "PATIENT" && appointment.startAt <= new Date()) throw new AppError(409, "This appointment can no longer be cancelled");
    if (req.currentUser.role === "DOCTOR" && appointment.status !== "BOOKED") throw new AppError(409, "Only a booked appointment can be cancelled");
  }

  const updated = await updateAppointmentStatus(appointment._id, status);
  if (!updated) throw new AppError(409, "Appointment or payment state changed. Refresh and try again");

  if (status === "CANCELLED") {
    await getSlotsCollection().updateOne({ _id: appointment.slotId, status: "BOOKED" }, { $set: { status: "AVAILABLE", updatedAt: new Date() } });
  }
  sendResponse(res, 200, {
    success: true,
    message: "Appointment updated successfully",
    data: { id: updated._id.toString(), status: updated.status, paymentStatus: updated.paymentStatus },
  });
});

export const markAppointmentAttendance = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const appointmentId = getRouteParam(req.params.id);
  if (!appointmentId || !ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment ID");
  const result = await updateAppointmentAttendance(new ObjectId(appointmentId), doctor._id, req.body.attendanceStatus);
  if (!result) throw new AppError(404, "Active appointment for this doctor was not found");
  sendResponse(res, 200, { success: true, message: "Attendance saved", data: { appointmentId, attendanceStatus: req.body.attendanceStatus } });
});

export const saveConsultationNotes = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const appointmentId = getRouteParam(req.params.id);
  if (!appointmentId || !ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment ID");
  const notes = (req.body as { consultationNotes: string }).consultationNotes;
  const result = await updateAppointmentConsultationNotes(new ObjectId(appointmentId), doctor._id, notes);
  if (!result) throw new AppError(409, "Notes can be saved only for your in-progress or completed appointment");
  sendResponse(res, 200, { success: true, message: "Consultation notes saved", data: { appointmentId, consultationNotes: notes } });
});
