import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { findDoctorByUserId, listApprovedDoctors, listPendingDoctors } from "./doctor.repository.js";
import { applyAsDoctor, reviewDoctorApplication } from "./doctor.service.js";
import { toPublicDoctor } from "./doctor.types.js";
import { findUserById, getUsersCollection } from "../users/user.repository.js";
import { countApprovedDoctors } from "./doctor.repository.js";

export const applyDoctor = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await applyAsDoctor(req.currentUser.id, req.body);
  sendResponse(res, 201, { success: true, message: "Doctor application submitted for review", data: { id: doctor._id.toString(), verificationStatus: doctor.verificationStatus } });
});

export const getMyDoctorProfile = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await findDoctorByUserId(new ObjectId(req.currentUser.id));
  if (!doctor) throw new AppError(404, "Doctor profile not found");
  sendResponse(res, 200, { success: true, message: "Doctor profile retrieved", data: { id: doctor._id.toString(), verificationStatus: doctor.verificationStatus, departmentId: doctor.departmentId.toString(), clinicIds: doctor.clinicIds.map((id) => id.toString()), qualifications: doctor.qualifications, experienceYears: doctor.experienceYears, consultationFee: doctor.consultationFee, bio: doctor.bio, licenseNumber: doctor.licenseNumber, verificationNote: doctor.verificationNote } });
});

export const getPendingDoctors = asyncHandler(async (_req: Request, res: Response) => {
  const doctors = await listPendingDoctors();
  const data = await Promise.all(doctors.map(async (doctor) => {
    const user = await findUserById(doctor.userId);
    return { id: doctor._id.toString(), name: user?.name ?? "Unknown", email: user?.email ?? null, departmentId: doctor.departmentId.toString(), clinicIds: doctor.clinicIds.map((id) => id.toString()), qualifications: doctor.qualifications, experienceYears: doctor.experienceYears, consultationFee: doctor.consultationFee, bio: doctor.bio, licenseNumber: doctor.licenseNumber, verificationStatus: doctor.verificationStatus, createdAt: doctor.createdAt };
  }));
  sendResponse(res, 200, { success: true, message: "Pending applications retrieved", data });
});

export const reviewDoctor = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const body = req.body as { status: "APPROVED" | "REJECTED"; note?: string | null };
  const doctorId = getRouteParam(req.params.id);\n  if (!doctorId) throw new AppError(400, "Invalid doctor id");\n  const doctor = await reviewDoctorApplication(doctorId, req.currentUser.id, body.status, body.note ?? null);
  sendResponse(res, 200, { success: true, message: "Doctor application reviewed", data: { id: doctor._id.toString(), verificationStatus: doctor.verificationStatus, reviewedAt: doctor.reviewedAt } });
});

export const searchDoctors = asyncHandler(async (req: Request, res: Response) => {
  const department = typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;
  const clinic = typeof req.query.clinicId === "string" ? req.query.clinicId : undefined;
  const queryText = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  if ((department && !ObjectId.isValid(department)) || (clinic && !ObjectId.isValid(clinic))) throw new AppError(400, "Invalid filter id");
  const minFee = req.query.minFee === undefined ? undefined : Number(req.query.minFee);
  const maxFee = req.query.maxFee === undefined ? undefined : Number(req.query.maxFee);
  const minExperience = req.query.minExperience === undefined ? undefined : Number(req.query.minExperience);
  if ((minFee !== undefined && (!Number.isFinite(minFee) || minFee < 0)) ||
      (maxFee !== undefined && (!Number.isFinite(maxFee) || maxFee < 0)) ||
      (minExperience !== undefined && (!Number.isInteger(minExperience) || minExperience < 0)) ||
      (minFee !== undefined && maxFee !== undefined && minFee > maxFee)) {
    throw new AppError(400, "Invalid doctor search filters");
  }
  const sortValue = typeof req.query.sort === "string" ? req.query.sort : "newest";
  if (!["newest", "fee-low", "fee-high", "experience"].includes(sortValue)) throw new AppError(400, "Invalid sort option");
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter: {
    departmentId?: ObjectId; clinicId?: ObjectId; userIds?: ObjectId[];
    minFee?: number; maxFee?: number; minExperience?: number;
    sort?: "fee-low" | "fee-high" | "experience" | "newest";
    skip: number; limit: number;
  } = { skip: (page - 1) * limit, limit, sort: sortValue as "fee-low" | "fee-high" | "experience" | "newest" };
  if (department) filter.departmentId = new ObjectId(department);
  if (clinic) filter.clinicId = new ObjectId(clinic);
  if (minFee !== undefined) filter.minFee = minFee;
  if (maxFee !== undefined) filter.maxFee = maxFee;
  if (minExperience !== undefined) filter.minExperience = minExperience;
  const userFilter: { role: "DOCTOR"; accountStatus: "ACTIVE"; name?: { $regex: string; $options: "i" } } = { role: "DOCTOR", accountStatus: "ACTIVE" };
  if (queryText) {
    const escaped = queryText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    userFilter.name = { $regex: escaped, $options: "i" };
  }
  const matchingUsers = await getUsersCollection().find(userFilter).toArray();
  filter.userIds = matchingUsers.map((user) => user._id);
  if (filter.userIds.length === 0) {
    sendResponse(res, 200, { success: true, message: "Doctors retrieved", data: [], meta: { page, limit, total: 0, pages: 0 } });
    return;
  }
  const [doctors, total] = await Promise.all([listApprovedDoctors(filter), countApprovedDoctors(filter)]);
  const data = await Promise.all(doctors.map(async (doctor) => {
    const user = await findUserById(doctor.userId);
    return user ? toPublicDoctor(doctor, user.name) : null;
  }));
  sendResponse(res, 200, { success: true, message: "Doctors retrieved", data: data.filter((item) => item !== null), meta: { page, limit, total, pages: Math.ceil(total / limit) } });
});
