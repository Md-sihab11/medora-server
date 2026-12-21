import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { listFeaturedDoctors } from "../doctors/doctor.repository.js";
import { getDepartmentsCollection } from "../departments/department.repository.js";
import { insertSymptomLog } from "../medical-records/medical-record.repository.js";
import { triageSymptoms } from "./triage.service.js";

export const triage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");

  const input = req.body as {
    symptoms: string;
    age?: number;
    duration?: string;
  };
  const result = await triageSymptoms(input);

  const now = new Date();
  const log = await insertSymptomLog({
    patientId: new ObjectId(req.currentUser.id),
    symptoms: input.symptoms,
    age: input.age ?? null,
    duration: input.duration ?? null,
    suggestedDepartments: result.suggestedDepartments,
    urgency: result.urgency as "ROUTINE_REVIEW" | "EMERGENCY",
    source: result.source,
    createdAt: now,
  });

  let recommendedSpecialists: Array<{
    id: string;
    name: string;
    departmentId: string;
    clinicIds: string[];
    qualifications: string[];
    experienceYears: number;
    consultationFee: number;
    rating: number;
    reviewCount: number;
  }> = [];

  if (result.urgency !== "EMERGENCY") {
    const departments = await getDepartmentsCollection()
      .find({ isActive: true })
      .toArray();
    const suggestions = new Set(
      result.suggestedDepartments.map((name) => name.trim().toLocaleLowerCase())
    );
    const matchedDepartmentIds = departments
      .filter((department) => suggestions.has(department.name.toLocaleLowerCase()))
      .map((department) => department._id);

    const doctors = await listFeaturedDoctors(5, matchedDepartmentIds);
    recommendedSpecialists = doctors.map((doctor) => ({
      id: doctor._id.toString(),
      name: doctor.name,
      departmentId: doctor.departmentId.toString(),
      clinicIds: doctor.clinicIds.map((id) => id.toString()),
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      consultationFee: doctor.consultationFee,
      rating: doctor.rating,
      reviewCount: doctor.reviewCount,
    }));
  }

  sendResponse(res, 200, {
    success: true,
    message: "Specialty guidance generated. This is not a medical diagnosis.",
    data: {
      ...result,
      symptomLogId: log._id.toString(),
      recommendedSpecialists,
    },
  });
});
