import type { ObjectId } from "mongodb";

export type AppointmentStatus =
  | "BOOKED"
  | "IN_PROGRESS"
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
  consultationMode?: "IN_PERSON" | "ONLINE";
  status: AppointmentStatus;
  paymentStatus: AppointmentPaymentStatus;
  createdAt: Date;
  updatedAt: Date;
}
