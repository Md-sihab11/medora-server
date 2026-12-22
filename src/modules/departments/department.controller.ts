import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import {
  findDepartmentBySlug, insertDepartment, listDepartments, updateDepartment,
} from "./department.repository.js";
import { toPublicDepartment } from "./department.types.js";

export const getDepartments = asyncHandler(async (_req: Request, res: Response) => {
  const departments = await listDepartments(true);
  const cardReadyDepartments = departments.filter(
    (department) => department.imageUrl?.startsWith("https://")
  );
  sendResponse(res, 200, { success: true, message: "Departments retrieved", data: cardReadyDepartments.map(toPublicDepartment) });
});

export const createDepartment = asyncHandler(async (req: Request, res: Response) => {
  const slug = req.body.slug as string;
  if (await findDepartmentBySlug(slug)) throw new AppError(409, "Department slug already exists");
  try {
    const department = await insertDepartment({
      name: req.body.name as string,
      slug,
      description: (req.body.description as string | undefined) ?? "",
      imageUrl: req.body.imageUrl as string,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    sendResponse(res, 201, { success: true, message: "Department created", data: toPublicDepartment(department) });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new AppError(409, "Department slug already exists");
    }
    throw error;
  }
});

export const patchDepartment = asyncHandler(async (req: Request, res: Response) => {
  const departmentId = getRouteParam(req.params.id);
  if (!departmentId || !ObjectId.isValid(departmentId)) throw new AppError(400, "Invalid department id");
  const changes = req.body as {
    name?: string;
    slug?: string;
    description?: string;
    imageUrl?: string;
    isActive?: boolean;
  };
  if (changes.slug) {
    const existing = await findDepartmentBySlug(changes.slug);
    if (existing && existing._id.toString() !== departmentId) throw new AppError(409, "Department slug already exists");
  }
  try {
    const department = await updateDepartment(new ObjectId(departmentId), changes);
    if (!department) throw new AppError(404, "Department not found");
    sendResponse(res, 200, { success: true, message: "Department updated", data: toPublicDepartment(department) });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new AppError(409, "Department slug already exists");
    }
    throw error;
  }
});
