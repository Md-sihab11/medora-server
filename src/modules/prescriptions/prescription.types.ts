import type { ObjectId } from "mongodb";
export interface PrescriptionDocument {
  _id: ObjectId; appointmentId: ObjectId; patientId: ObjectId; doctorId: ObjectId;
  diagnosisNotes: string; medicines: Array<{ name: string; dosage: string; frequency: string; duration: string; instructions: string }>;
  advice: string; createdAt: Date; updatedAt: Date;
}
