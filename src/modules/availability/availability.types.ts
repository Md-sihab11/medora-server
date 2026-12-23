import type { ObjectId } from "mongodb";

export type ConsultationMode = "IN_PERSON" | "ONLINE";

export interface SlotDocument {
  _id: ObjectId;
  doctorId: ObjectId;
  clinicId: ObjectId;
  startAt: Date;
  endAt: Date;
  status: "AVAILABLE" | "BOOKED";
  /** Optional only for legacy slots created before mode and fee were added. */
  consultationFee?: number;
  mode?: ConsultationMode;
  createdAt: Date;
  updatedAt: Date;
}
