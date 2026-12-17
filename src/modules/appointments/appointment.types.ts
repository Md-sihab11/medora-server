import type { ObjectId } from "mongodb";
export type AppointmentStatus = "BOOKED" | "COMPLETED" | "CANCELLED";
export interface AppointmentDocument {
  _id: ObjectId; patientId: ObjectId; doctorId: ObjectId; slotId: ObjectId;
  clinicId: ObjectId; startAt: Date; endAt: Date; reason: string;
  status: AppointmentStatus; paymentStatus: "NOT_INTEGRATED";
  createdAt: Date; updatedAt: Date;
}
