import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { insertClinic, listClinics, updateClinic } from "./clinic.repository.js";
import { toPublicClinic } from "./clinic.types.js";

export const getClinics = asyncHandler(async (_req: Request, res: Response) => {
  const clinics = await listClinics(true);
  const cardReadyClinics = clinics.filter(
    (clinic) => clinic.logoUrl?.startsWith("https://") && clinic.coverImageUrl?.startsWith("https://")
  );
  sendResponse(res, 200, { success: true, message: "Clinics retrieved", data: cardReadyClinics.map(toPublicClinic) });
});

export const createClinic = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const now = new Date();
  const clinic = await insertClinic({
    name: req.body.name as string,
    description: (req.body.description as string | undefined) ?? "",
    address: req.body.address as string,
    city: req.body.city as string,
    phone: req.body.phone as string,
    logoUrl: req.body.logoUrl as string,
    coverImageUrl: req.body.coverImageUrl as string,
    isActive: true,
    createdBy: new ObjectId(req.currentUser.id),
    createdAt: now,
    updatedAt: now,
  });
  sendResponse(res, 201, { success: true, message: "Clinic created", data: toPublicClinic(clinic) });
});

export const patchClinic = asyncHandler(async (req: Request, res: Response) => {
  const clinicId = getRouteParam(req.params.id);
  if (!clinicId || !ObjectId.isValid(clinicId)) throw new AppError(400, "Invalid clinic id");
  const clinic = await updateClinic(
    new ObjectId(clinicId),
    req.body as { name?: string; description?: string; address?: string; city?: string; phone?: string; logoUrl?: string; coverImageUrl?: string; isActive?: boolean }
  );
  if (!clinic) throw new AppError(404, "Clinic not found");
  sendResponse(res, 200, { success: true, message: "Clinic updated", data: toPublicClinic(clinic) });
});
