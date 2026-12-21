import type { ObjectId } from "mongodb";

export type ConsultationMode = "IN_PERSON" | "ONLINE";

export interface SlotDocument {
  _id: ObjectId;
  doctorId: ObjectId;
  clinicId: ObjectId;
  startAt: Date;
  endAt: Date;
  consultationFee: number;
  consultationMode: ConsultationMode;
  status: "AVAILABLE" | "BOOKED";
  createdAt: Date;
  updatedAt: Date;
}
