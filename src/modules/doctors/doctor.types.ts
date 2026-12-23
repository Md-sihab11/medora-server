import type { ObjectId } from "mongodb";

export const DOCTOR_STATUSES = {
  PENDING_REVIEW: "PENDING_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type DoctorStatus = (typeof DOCTOR_STATUSES)[keyof typeof DOCTOR_STATUSES];

export interface DoctorDocument {
  _id: ObjectId;
  userId: ObjectId;
  departmentId: ObjectId;
  clinicIds: ObjectId[];
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  bio: string;
  licenseNumber: string;
  licenseDocumentUrl?: string | null;
  licenseDocumentName?: string | null;
  verificationStatus: DoctorStatus;
  verificationNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  reviewedAt: Date | null;
  reviewedBy: ObjectId | null;
}
export type NewDoctor = Omit<DoctorDocument, "_id">;
export type PublicDoctor = {
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  departmentId: string;
  clinicIds: string[];
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  bio: string;
  verificationStatus: DoctorStatus;
  createdAt: Date;
};
export const toPublicDoctor = (doctor: DoctorDocument, name: string, avatarUrl: string | null = null): PublicDoctor => ({
  id: doctor._id.toString(),
  userId: doctor.userId.toString(),
  name,
  avatarUrl,
  departmentId: doctor.departmentId.toString(),
  clinicIds: doctor.clinicIds.map((id) => id.toString()),
  qualifications: doctor.qualifications,
  experienceYears: doctor.experienceYears,
  consultationFee: doctor.consultationFee,
  bio: doctor.bio,
  verificationStatus: doctor.verificationStatus,
  createdAt: doctor.createdAt,
});
