import type { ObjectId } from "mongodb";
import type { ConsultationMode } from "../availability/availability.types.js";

export type AppointmentStatus = "BOOKED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type AppointmentPaymentStatus = "NOT_INTEGRATED" | "PENDING" | "PAID" | "FAILED";
export type AttendanceStatus = "NOT_MARKED" | "PRESENT" | "NO_SHOW";

export interface AppointmentDocument {
  _id: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  slotId: ObjectId;
  clinicId: ObjectId;
  startAt: Date;
  endAt: Date;
  reason: string;
  consultationFee: number;
  mode?: ConsultationMode;
  status: AppointmentStatus;
  paymentStatus: AppointmentPaymentStatus;
  attendanceStatus?: AttendanceStatus;
  consultationNotes?: string | null;
  consultationNotesUpdatedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
