import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import { ensureApprovedDoctor } from "../doctors/doctor.service.js";
import {
  countPatientSymptomLogs,
  listPatientSymptomLogs,
} from "./medical-record.repository.js";

export const getMySymptomLogs = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");

  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const patientId = new ObjectId(req.currentUser.id);
  const [logs, total] = await Promise.all([
    listPatientSymptomLogs(patientId, pagination),
    countPatientSymptomLogs(patientId),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Your symptom history retrieved",
    data: logs.map((log) => ({
      id: log._id.toString(),
      symptoms: log.symptoms,
      age: log.age,
      duration: log.duration,
      suggestedDepartments: log.suggestedDepartments,
      urgency: log.urgency,
      source: log.source,
      createdAt: log.createdAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

export const getPatientSymptomLogs = asyncHandler(async (req: Request, res: Response) => {
  const patientIdParam = getRouteParam(req.params.patientId);
  if (!req.currentUser || !patientIdParam || !ObjectId.isValid(patientIdParam)) {
    throw new AppError(400, "Invalid patient id");
  }

  const doctor = await ensureApprovedDoctor(req.currentUser.id);
  const patientId = new ObjectId(patientIdParam);
  const hasCareRelationship = await getDatabase()
    .collection("appointments")
    .findOne({ doctorId: doctor._id, patientId });

  if (!hasCareRelationship) {
    throw new AppError(403, "Patient history is available only for your own patients");
  }

  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const [logs, total] = await Promise.all([
    listPatientSymptomLogs(patientId, pagination),
    countPatientSymptomLogs(patientId),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Patient symptom history retrieved",
    data: logs.map((log) => ({
      id: log._id.toString(),
      symptoms: log.symptoms,
      age: log.age,
      duration: log.duration,
      suggestedDepartments: log.suggestedDepartments,
      urgency: log.urgency,
      source: log.source,
      createdAt: log.createdAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});
