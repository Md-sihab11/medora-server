import type { ObjectId } from "mongodb";

export type AppointmentStatus =
  | "BOOKED"
  | "COMPLETED"
  | "CANCELLED";

export type AppointmentPaymentStatus =
  | "NOT_INTEGRATED"
  | "PENDING"
  | "PAID"
  | "FAILED";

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
  status: AppointmentStatus;
  paymentStatus: AppointmentPaymentStatus;
  createdAt: Date;
  updatedAt: Date;
}