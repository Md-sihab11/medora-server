import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { DepartmentDocument, NewDepartment } from "./department.types.js";

const COLLECTION = "departments";
export const getDepartmentsCollection = (): Collection<DepartmentDocument> =>
  getDatabase().collection<DepartmentDocument>(COLLECTION);

export const ensureDepartmentIndexes = async (): Promise<void> => {
  await getDepartmentsCollection().createIndex(
    { slug: 1 },
    { unique: true, name: "departments_slug_unique" }
  );
  await getDepartmentsCollection().createIndex(
    { isActive: 1, name: 1 },
    { name: "departments_active_name" }
  );
};

export const listDepartments = (includeInactive = false): Promise<DepartmentDocument[]> =>
  getDepartmentsCollection()
    .find(includeInactive ? {} : { isActive: true })
    .sort({ name: 1 })
    .toArray();

export const findDepartmentById = (id: ObjectId): Promise<DepartmentDocument | null> =>
  getDepartmentsCollection().findOne({ _id: id });

export const findDepartmentBySlug = (slug: string): Promise<DepartmentDocument | null> =>
  getDepartmentsCollection().findOne({ slug });

export const insertDepartment = async (input: NewDepartment): Promise<DepartmentDocument> => {
  const document: DepartmentDocument = { _id: new ObjectId(), ...input };
  await getDepartmentsCollection().insertOne(document);
  return document;
};

export const updateDepartment = async (
  id: ObjectId,
  changes: Partial<Pick<DepartmentDocument, "name" | "slug" | "description" | "imageUrl" | "isActive">>
): Promise<DepartmentDocument | null> => {
  await getDepartmentsCollection().updateOne(
    { _id: id },
    { $set: { ...changes, updatedAt: new Date() } }
  );
  return findDepartmentById(id);
};
