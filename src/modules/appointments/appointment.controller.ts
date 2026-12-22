import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import { getSlotsCollection } from "../availability/availability.repository.js";
import { findDoctorById } from "../doctors/doctor.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import {
  findAppointmentById,
  insertAppointment,
  listDoctorAppointments,
  listPatientAppointments,
  updateAppointmentStatus,
} from "./appointment.repository.js";

export const bookAppointment = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const slotId = new ObjectId(req.body.slotId as string);
    const slot = await getSlotsCollection().findOneAndUpdate(
      {
        _id: slotId,
        status: "AVAILABLE",
        startAt: { $gt: new Date() },
      },
      {
        $set: {
          status: "BOOKED",
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    if (!slot) {
      throw new AppError(409, "This slot is no longer available");
    }

    try {
      const doctor = await findDoctorById(slot.doctorId);

      if (!doctor || doctor.verificationStatus !== "APPROVED") {
        throw new AppError(409, "Doctor is not available for booking");
      }

      const now = new Date();
      const appointment = await insertAppointment({
        patientId: new ObjectId(req.currentUser.id),
        doctorId: slot.doctorId,
        slotId: slot._id,
        clinicId: slot.clinicId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        reason: req.body.reason as string,
        consultationFee: doctor.consultationFee,
        status: "BOOKED",
        paymentStatus: "NOT_INTEGRATED",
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
          startAt: appointment.startAt,
          endAt: appointment.endAt,
        },
      });
    } catch (error) {
      await getSlotsCollection().updateOne(
        { _id: slot._id, status: "BOOKED" },
        {
          $set: {
            status: "AVAILABLE",
            updatedAt: new Date(),
          },
        }
      );

      throw error;
    }
  }
);

export const getMyAppointments = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const patientId = new ObjectId(req.currentUser.id);
    const records =
      req.currentUser.role === "DOCTOR"
        ? await listDoctorAppointments(
            (await ensureApprovedDoctor(req.currentUser.id))._id
          )
        : await listPatientAppointments(patientId);

    const patientIds = [...new Map(
      records.map((appointment) => [
        appointment.patientId.toString(),
        appointment.patientId,
      ])
    ).values()];

    const patients = patientIds.length
      ? await getUsersCollection()
          .find(
            { _id: { $in: patientIds } },
            { projection: { name: 1, avatarUrl: 1 } }
          )
          .toArray()
      : [];

    const patientsById = new Map(
      patients.map((patient) => [patient._id.toString(), patient])
    );

    sendResponse(res, 200, {
      success: true,
      message: "Appointments retrieved successfully",
      data: records.map((appointment) => {
        const patient = patientsById.get(appointment.patientId.toString());

        return {
          id: appointment._id.toString(),
          doctorId: appointment.doctorId.toString(),
          patientId: appointment.patientId.toString(),
          patient: patient
            ? {
                id: patient._id.toString(),
                name: patient.name,
                avatarUrl: patient.avatarUrl ?? null,
              }
            : null,
          slotId: appointment.slotId.toString(),
          clinicId: appointment.clinicId.toString(),
          startAt: appointment.startAt,
          endAt: appointment.endAt,
          reason: appointment.reason,
          consultationFee: appointment.consultationFee,
          status: appointment.status,
          paymentStatus: appointment.paymentStatus,
          createdAt: appointment.createdAt,
        };
      }),
    });
  }
);

export const changeAppointmentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const appointmentId = getRouteParam(req.params.id);

    if (
      !req.currentUser ||
      !appointmentId ||
      !ObjectId.isValid(appointmentId)
    ) {
      throw new AppError(400, "Invalid appointment request");
    }

    const appointment = await findAppointmentById(
      new ObjectId(appointmentId)
    );

    if (!appointment) {
      throw new AppError(404, "Appointment not found");
    }

    const status = (req.body as {
      status: "COMPLETED" | "CANCELLED";
    }).status;

    if (req.currentUser.role === "DOCTOR") {
      const doctor = await ensureApprovedDoctor(req.currentUser.id);

      if (!appointment.doctorId.equals(doctor._id)) {
        throw new AppError(403, "You cannot update this appointment");
      }
    } else if (req.currentUser.role === "PATIENT") {
      if (
        status !== "CANCELLED" ||
        !appointment.patientId.equals(new ObjectId(req.currentUser.id))
      ) {
        throw new AppError(
          403,
          "Patients may only cancel their own appointments"
        );
      }
    } else {
      throw new AppError(403, "You cannot update this appointment");
    }

    if (appointment.status !== "BOOKED") {
      throw new AppError(409, "Only booked appointments can be updated");
    }

    if (status === "CANCELLED") {
      if (appointment.paymentStatus === "PENDING") {
        throw new AppError(
          409,
          "Please wait until the payment attempt is completed or expires"
        );
      }

      if (appointment.paymentStatus === "PAID") {
        throw new AppError(
          409,
          "Paid appointments cannot be cancelled until a refund process is available"
        );
      }

      if (
        req.currentUser.role === "PATIENT" &&
        appointment.startAt <= new Date()
      ) {
        throw new AppError(
          409,
          "This appointment can no longer be cancelled"
        );
      }
    }

    if (
      status === "COMPLETED" &&
      appointment.paymentStatus === "PENDING"
    ) {
      throw new AppError(
        409,
        "The appointment cannot be completed while payment is pending"
      );
    }

    if (
      req.currentUser.role === "DOCTOR" &&
      status === "COMPLETED" &&
      appointment.endAt > new Date()
    ) {
      throw new AppError(
        409,
        "An appointment can be completed only after its scheduled end time"
      );
    }

    const updated = await updateAppointmentStatus(
      appointment._id,
      status
    );

    if (!updated) {
      throw new AppError(
        409,
        "Appointment or payment state changed. Refresh and try again"
      );
    }

    if (status === "CANCELLED") {
      await getSlotsCollection().updateOne(
        { _id: appointment.slotId, status: "BOOKED" },
        {
          $set: {
            status: "AVAILABLE",
            updatedAt: new Date(),
          },
        }
      );
    }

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
