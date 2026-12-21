import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getMongoClient } from "../../config/database.js";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { getDoctorsCollection } from "../doctors/doctor.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import { getSlotsCollection } from "../availability/availability.repository.js";
import type { AppointmentDocument } from "./appointment.types.js";
import {
  countDoctorAppointments,
  countPatientAppointments,
  findAppointmentById,
  insertAppointment,
  listDoctorAppointments,
  listPatientAppointments,
  updateAppointmentStatus,
} from "./appointment.repository.js";

export const bookAppointment = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) throw new AppError(401, "Authentication required");

    const slotId = new ObjectId(req.body.slotId as string);
    const patientId = new ObjectId(req.currentUser.id);
    const session = getMongoClient().startSession();
    let appointment: AppointmentDocument | undefined;

    try {
      appointment = await session.withTransaction(async () => {
        const now = new Date();
        const slot = await getSlotsCollection().findOneAndUpdate(
          {
            _id: slotId,
            status: "AVAILABLE",
            startAt: { $gt: now },
          },
          {
            $set: {
              status: "BOOKED",
              updatedAt: now,
            },
          },
          { returnDocument: "after", session }
        );

        if (!slot) throw new AppError(409, "This slot is no longer available");

        const doctor = await getDoctorsCollection().findOne(
          { _id: slot.doctorId, verificationStatus: "APPROVED" },
          { session }
        );

        if (!doctor) throw new AppError(409, "Doctor is not available for booking");

        const doctorUser = await getUsersCollection().findOne(
          {
            _id: doctor.userId,
            role: "DOCTOR",
            accountStatus: "ACTIVE",
          },
          { session }
        );

        if (!doctorUser) throw new AppError(409, "Doctor account is unavailable for booking");

        return insertAppointment(
          {
            patientId,
            doctorId: slot.doctorId,
            slotId: slot._id,
            clinicId: slot.clinicId,
            startAt: slot.startAt,
            endAt: slot.endAt,
            reason: req.body.reason as string,
            consultationFee: slot.consultationFee ?? doctor.consultationFee,
            consultationMode: slot.consultationMode ?? "IN_PERSON",
            status: "BOOKED",
            paymentStatus: "NOT_INTEGRATED",
            createdAt: now,
            updatedAt: now,
          },
          session
        );
      });
    } finally {
      await session.endSession();
    }

    if (!appointment) throw new AppError(500, "Appointment could not be created");

    sendResponse(res, 201, {
      success: true,
      message: "Appointment booked successfully",
      data: {
        id: appointment._id.toString(),
        status: appointment.status,
        paymentStatus: appointment.paymentStatus,
        consultationFee: appointment.consultationFee,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
      },
    });
  }
);

export const getMyAppointments = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) throw new AppError(401, "Authentication required");

    const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
    const [records, total] = req.currentUser.role === "DOCTOR"
      ? await (async () => {
          const doctor = await ensureApprovedDoctor(req.currentUser!.id);
          return Promise.all([
            listDoctorAppointments(doctor._id, pagination),
            countDoctorAppointments(doctor._id),
          ]);
        })()
      : await Promise.all([
          listPatientAppointments(new ObjectId(req.currentUser.id), pagination),
          countPatientAppointments(new ObjectId(req.currentUser.id)),
        ]);

    sendResponse(res, 200, {
      success: true,
      message: "Appointments retrieved successfully",
      data: records.map((appointment) => ({
        id: appointment._id.toString(),
        doctorId: appointment.doctorId.toString(),
        patientId: appointment.patientId.toString(),
        slotId: appointment.slotId.toString(),
        clinicId: appointment.clinicId.toString(),
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        reason: appointment.reason,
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
  }
);

export const changeAppointmentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const appointmentId = getRouteParam(req.params.id);

    if (!req.currentUser || !appointmentId || !ObjectId.isValid(appointmentId)) {
      throw new AppError(400, "Invalid appointment request");
    }

    const status = (req.body as {
      status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
    }).status;
    const doctor = req.currentUser.role === "DOCTOR"
      ? await ensureApprovedDoctor(req.currentUser.id)
      : null;
    const currentUserId = new ObjectId(req.currentUser.id);
    const session = getMongoClient().startSession();
    let updated: AppointmentDocument | undefined;

    try {
      updated = await session.withTransaction(async () => {
        const appointment = await findAppointmentById(
          new ObjectId(appointmentId),
          session
        );

        if (!appointment) throw new AppError(404, "Appointment not found");

        if (doctor) {
          if (!appointment.doctorId.equals(doctor._id)) {
            throw new AppError(403, "You cannot update this appointment");
          }
        } else if (
          req.currentUser!.role === "PATIENT" &&
          (status !== "CANCELLED" || !appointment.patientId.equals(currentUserId))
        ) {
          throw new AppError(403, "Patients may only cancel their own appointments");
        } else if (req.currentUser!.role !== "PATIENT") {
          throw new AppError(403, "You cannot update this appointment");
        }

        if (
          (status === "CANCELLED" || status === "IN_PROGRESS") &&
          appointment.status !== "BOOKED"
        ) {
          throw new AppError(409, "Only booked appointments can be cancelled or started");
        }
        if (status === "COMPLETED" && appointment.status !== "IN_PROGRESS") {
          throw new AppError(409, "Only in-progress consultations can be completed");
        }

        if (status === "CANCELLED") {
          if (appointment.paymentStatus === "PENDING") {
            throw new AppError(409, "Please wait until the payment attempt is completed or expires");
          }
          if (appointment.paymentStatus === "PAID") {
            throw new AppError(409, "Paid appointments cannot be cancelled until a refund process is available");
          }
          if (req.currentUser!.role === "PATIENT" && appointment.startAt <= new Date()) {
            throw new AppError(409, "This appointment can no longer be cancelled");
          }
        }

        if (status !== "CANCELLED" && !doctor) {
          throw new AppError(403, "Only the assigned doctor can update consultation progress");
        }

        if (
          (status === "IN_PROGRESS" || status === "COMPLETED") &&
          appointment.paymentStatus === "PENDING"
        ) {
          throw new AppError(409, "Consultation cannot progress while payment is pending");
        }

        const paymentsEnabled = Boolean(
          env.STRIPE_SECRET_KEY ||
          (env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD)
        );
        if (
          (status === "IN_PROGRESS" || status === "COMPLETED") &&
          paymentsEnabled &&
          appointment.paymentStatus !== "PAID"
        ) {
          throw new AppError(409, "A successful payment is required before consultation can progress");
        }

        if (doctor && status === "IN_PROGRESS" && appointment.startAt > new Date()) {
          throw new AppError(409, "A consultation can start only at or after its scheduled start time");
        }

        if (doctor && status === "COMPLETED" && appointment.endAt > new Date()) {
          throw new AppError(409, "An appointment can be completed only after its scheduled end time");
        }

        const changedAppointment = await updateAppointmentStatus(
          appointment._id,
          status,
          session
        );

        if (!changedAppointment) {
          throw new AppError(409, "Appointment or payment state changed. Refresh and try again");
        }

        if (status === "CANCELLED") {
          const released = await getSlotsCollection().updateOne(
            { _id: appointment.slotId, status: "BOOKED" },
            { $set: { status: "AVAILABLE", updatedAt: new Date() } },
            { session }
          );

          if (released.modifiedCount !== 1) {
            throw new AppError(409, "Appointment slot state changed. Refresh and try again");
          }
        }

        return changedAppointment;
      });
    } finally {
      await session.endSession();
    }

    if (!updated) throw new AppError(500, "Appointment status could not be updated");

    sendResponse(res, 200, {
      success: true,
      message: "Appointment updated successfully",
      data: {
        id: updated._id.toString(),
        status: updated.status,
        paymentStatus: updated.paymentStatus,
      },
    });
  }
);
