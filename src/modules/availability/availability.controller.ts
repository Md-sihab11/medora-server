import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";
import { getDoctorsCollection } from "../doctors/doctor.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import type { SlotDocument } from "./availability.types.js";
import {
  countAvailableSlots,
  countDoctorSlots,
  deleteAvailableSlot,
  getSlotsCollection,
  insertSlot,
  listAvailableSlots,
  listDoctorSlots,
  updateSlot,
} from "./availability.repository.js";
import { withDoctorScheduleLock } from "./schedule-lock.repository.js";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === 11000;

const validateSlotWindow = (startAt: Date, endAt: Date): void => {
  const duration = endAt.getTime() - startAt.getTime();
  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    startAt <= new Date() ||
    duration < 15 * 60 * 1000 ||
    duration > 4 * 60 * 60 * 1000
  ) {
    throw new AppError(400, "Slot must be in the future and between 15 minutes and 4 hours");
  }
};

export const createDoctorSlot = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");

  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const clinicId = new ObjectId(req.body.clinicId as string);
  const clinic = await getClinicsCollection().findOne({ _id: clinicId, isActive: true });
  if (!clinic || !doctor.clinicIds.some((id) => id.equals(clinicId))) {
    throw new AppError(400, "Clinic is not assigned to this doctor");
  }

  const startAt = new Date(req.body.startAt as string);
  const endAt = new Date(req.body.endAt as string);
  const consultationFee = req.body.consultationFee as number;
  const consultationMode = req.body.consultationMode as "IN_PERSON" | "ONLINE";
  validateSlotWindow(startAt, endAt);

  try {
    const slot = await withDoctorScheduleLock(doctor._id, async () => {
      const overlapping = await getSlotsCollection().findOne({
        doctorId: doctor._id,
        startAt: { $lt: endAt },
        endAt: { $gt: startAt },
      });
      if (overlapping) throw new AppError(409, "This slot overlaps an existing doctor slot");

      const now = new Date();
      return insertSlot({
        doctorId: doctor._id,
        clinicId,
        startAt,
        endAt,
        consultationFee,
        consultationMode,
        status: "AVAILABLE",
        createdAt: now,
        updatedAt: now,
      });
    });

    sendResponse(res, 201, {
      success: true,
      message: "Availability slot created",
      data: {
        id: slot._id.toString(),
        startAt: slot.startAt,
        endAt: slot.endAt,
        consultationFee: slot.consultationFee,
        consultationMode: slot.consultationMode,
        status: slot.status,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new AppError(409, "A slot already exists at this start time");
    throw error;
  }
});

export const getDoctorSlots = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const pagination = parsePagination(req, { defaultLimit: 50, maxLimit: 100 });
  const [slots, total] = await Promise.all([
    listDoctorSlots(doctor._id, pagination),
    countDoctorSlots(doctor._id),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Doctor slots retrieved",
    data: slots.map((slot) => ({
      id: slot._id.toString(),
      clinicId: slot.clinicId.toString(),
      startAt: slot.startAt,
      endAt: slot.endAt,
      consultationFee: slot.consultationFee,
      consultationMode: slot.consultationMode,
      status: slot.status,
    })),
    meta: { page: pagination.page, limit: pagination.limit, total, pages: Math.ceil(total / pagination.limit) },
  });
});

export const searchAvailableSlots = asyncHandler(async (req: Request, res: Response) => {
  const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId : undefined;
  const clinicId = typeof req.query.clinicId === "string" ? req.query.clinicId : undefined;
  if ((doctorId && !ObjectId.isValid(doctorId)) || (clinicId && !ObjectId.isValid(clinicId))) {
    throw new AppError(400, "Invalid filter id");
  }

  const now = new Date();
  const requestedFrom = typeof req.query.from === "string" ? new Date(req.query.from) : now;
  const to = typeof req.query.to === "string"
    ? new Date(req.query.to)
    : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const from = requestedFrom < now ? now : requestedFrom;

  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    to <= from ||
    to.getTime() - from.getTime() > 90 * 24 * 60 * 60 * 1000
  ) {
    throw new AppError(400, "Date range must be valid and cannot exceed 90 days");
  }

  const pagination = parsePagination(req, { defaultLimit: 50, maxLimit: 100 });
  const doctorFilter = doctorId
    ? { _id: new ObjectId(doctorId), verificationStatus: "APPROVED" as const }
    : { verificationStatus: "APPROVED" as const };
  const approvedDoctors = await getDoctorsCollection()
    .find(doctorFilter)
    .project<{ _id: ObjectId; userId: ObjectId }>({ _id: 1, userId: 1 })
    .toArray();

  const activeUsers = approvedDoctors.length
    ? await getUsersCollection()
        .find({
          _id: { $in: approvedDoctors.map((doctor) => doctor.userId) },
          role: "DOCTOR",
          accountStatus: "ACTIVE",
        })
        .project<{ _id: ObjectId }>({ _id: 1 })
        .toArray()
    : [];

  const activeUserIds = new Set(activeUsers.map((user) => user._id.toString()));
  const activeDoctorIds = approvedDoctors
    .filter((doctor) => activeUserIds.has(doctor.userId.toString()))
    .map((doctor) => doctor._id);

  let activeClinic = true;
  if (clinicId) {
    activeClinic = Boolean(await getClinicsCollection().findOne({
      _id: new ObjectId(clinicId),
      isActive: true,
    }));
  }

  const filter = {
    doctorIds: activeClinic ? activeDoctorIds : [],
    ...(clinicId ? { clinicId: new ObjectId(clinicId) } : {}),
    from,
    to,
    skip: pagination.skip,
    limit: pagination.limit,
  };

  const [slots, total] = activeDoctorIds.length && activeClinic
    ? await Promise.all([listAvailableSlots(filter), countAvailableSlots(filter)])
    : [[], 0];

  sendResponse(res, 200, {
    success: true,
    message: "Available slots retrieved",
    data: slots.map((slot) => ({
      id: slot._id.toString(),
      doctorId: slot.doctorId.toString(),
      clinicId: slot.clinicId.toString(),
      startAt: slot.startAt,
      endAt: slot.endAt,
      consultationFee: slot.consultationFee,
      consultationMode: slot.consultationMode,
    })),
    meta: { page: pagination.page, limit: pagination.limit, total, pages: Math.ceil(total / pagination.limit) },
  });
});

export const updateDoctorSlot = asyncHandler(async (req: Request, res: Response) => {
  const slotParam = getRouteParam(req.params.id);
  if (!req.currentUser || !slotParam || !ObjectId.isValid(slotParam)) {
    throw new AppError(400, "Invalid slot request");
  }

  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const slotId = new ObjectId(slotParam);
  const body = req.body as {
    startAt?: string;
    endAt?: string;
    consultationFee?: number;
    consultationMode?: "IN_PERSON" | "ONLINE";
  };

  try {
    const updated = await withDoctorScheduleLock(doctor._id, async () => {
      const current = await getSlotsCollection().findOne({
        _id: slotId,
        doctorId: doctor._id,
        status: "AVAILABLE",
        startAt: { $gt: new Date() },
      });
      if (!current) throw new AppError(404, "Future available slot not found");

      const startAt = body.startAt ? new Date(body.startAt) : current.startAt;
      const endAt = body.endAt ? new Date(body.endAt) : current.endAt;
      validateSlotWindow(startAt, endAt);

      const overlapping = await getSlotsCollection().findOne({
        _id: { $ne: slotId },
        doctorId: doctor._id,
        startAt: { $lt: endAt },
        endAt: { $gt: startAt },
      });
      if (overlapping) throw new AppError(409, "This slot overlaps another doctor slot");

      return updateSlot(slotId, doctor._id, {
        startAt,
        endAt,
        consultationFee: body.consultationFee ?? current.consultationFee ?? doctor.consultationFee,
        consultationMode: body.consultationMode ?? current.consultationMode ?? "IN_PERSON",
      });
    });

    if (!updated) throw new AppError(409, "Slot could not be updated");
    sendResponse(res, 200, {
      success: true,
      message: "Availability slot updated",
      data: {
        id: updated._id.toString(),
        startAt: updated.startAt,
        endAt: updated.endAt,
        consultationFee: updated.consultationFee,
        consultationMode: updated.consultationMode,
        status: updated.status,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new AppError(409, "A slot already exists at this start time");
    throw error;
  }
});

export const removeDoctorSlot = asyncHandler(async (req: Request, res: Response) => {
  const slotParam = getRouteParam(req.params.id);
  if (!req.currentUser || !slotParam || !ObjectId.isValid(slotParam)) {
    throw new AppError(400, "Invalid slot request");
  }

  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const removed = await withDoctorScheduleLock(doctor._id, () =>
    deleteAvailableSlot(new ObjectId(slotParam), doctor._id)
  );
  if (!removed) throw new AppError(404, "Future available slot not found");
  sendResponse(res, 200, { success: true, message: "Availability slot deleted" });
});
