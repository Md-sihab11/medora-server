import type { ObjectId } from "mongodb";

export interface DepartmentDocument {
  _id: ObjectId;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NewDepartment = Omit<DepartmentDocument, "_id">;
export type PublicDepartment = Omit<DepartmentDocument, "_id"> & { id: string };

export const toPublicDepartment = (department: DepartmentDocument): PublicDepartment => ({
  id: department._id.toString(),
  name: department.name,
  slug: department.slug,
  description: department.description,
  imageUrl: department.imageUrl ?? null,
  isActive: department.isActive,
  createdAt: department.createdAt,
  updatedAt: department.updatedAt,
});
