import type { ObjectId } from "mongodb";

export interface ClinicDocument {
  _id: ObjectId;
  name: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  isActive: boolean;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type NewClinic = Omit<ClinicDocument, "_id">;
export type PublicClinic = Omit<ClinicDocument, "_id" | "createdBy" | "logoUrl" | "coverImageUrl"> & { id: string; logoUrl: string | null; coverImageUrl: string | null };

export const toPublicClinic = (clinic: ClinicDocument): PublicClinic => ({
  id: clinic._id.toString(),
  name: clinic.name,
  description: clinic.description,
  address: clinic.address,
  city: clinic.city,
  phone: clinic.phone,
  logoUrl: clinic.logoUrl ?? null,
  coverImageUrl: clinic.coverImageUrl ?? null,
  isActive: clinic.isActive,
  createdAt: clinic.createdAt,
  updatedAt: clinic.updatedAt,
});
