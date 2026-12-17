import type { ObjectId } from "mongodb";
export interface ReviewDocument {
  _id: ObjectId; appointmentId: ObjectId; patientId: ObjectId; doctorId: ObjectId;
  rating: number; comment: string; createdAt: Date; updatedAt: Date;
}
