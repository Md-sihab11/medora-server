import type { ObjectId } from "mongodb";
export interface SlotDocument {
  _id: ObjectId; doctorId: ObjectId; clinicId: ObjectId; startAt: Date; endAt: Date;
  status: "AVAILABLE" | "BOOKED"; createdAt: Date; updatedAt: Date;
}
