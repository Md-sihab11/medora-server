import type { ObjectId } from "mongodb";

export interface ClinicDocument {
  _id: ObjectId;
  name: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  isActive: boolean;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type NewClinic = Omit<ClinicDocument, "_id">;
export type PublicClinic = Omit<ClinicDocument, "_id" | "createdBy"> & { id: string };

export const toPublicClinic = (clinic: ClinicDocument): PublicClinic => ({
  id: clinic._id.toString(),
  name: clinic.name,
  description: clinic.description,
  address: clinic.address,
  city: clinic.city,
  phone: clinic.phone,
  isActive: clinic.isActive,
  createdAt: clinic.createdAt,
  updatedAt: clinic.updatedAt,
});
