
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";

import type { DepartmentDocument } from "../departments/department.types.js";
import type { DoctorDocument } from "../doctors/doctor.types.js";
import type { UserDocument } from "../users/user.types.js";
import type { ClinicDocument } from "../clinics/clinic.types.js";
import type { ReviewDocument } from "../reviews/review.types.js";
import type { SlotDocument } from "../availability/availability.types.js";

interface MatchInput {
  departmentNames: string[];
  city?: string;
  maxFee?: number;
  minExperience?: number;
  limit: number;
}

export const matchDoctors = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as MatchInput;

    const departmentsCollection =
      getDatabase().collection<DepartmentDocument>("departments");

    const doctorsCollection =
      getDatabase().collection<DoctorDocument>("doctors");

    const usersCollection =
      getDatabase().collection<UserDocument>("users");

    const clinicsCollection =
      getDatabase().collection<ClinicDocument>("clinics");

    const reviewsCollection =
      getDatabase().collection<ReviewDocument>("reviews");

    const slotsCollection =
      getDatabase().collection<SlotDocument>("slots");

    // Find active departments matching the triage suggestions.
    const departmentRegexes = input.departmentNames.map(
      (name) =>
        new RegExp(
          `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          "i"
        )
    );

    const departments = await departmentsCollection
      .find({
        isActive: true,
        name: { $in: departmentRegexes },
      })
      .toArray();

    if (departments.length === 0) {
      sendResponse(res, 200, {
        success: true,
        message: "No matching active medical departments found",
        data: [],
        meta: { total: 0 },
      });
      return;
    }

    const departmentIds = departments.map(
      (department) => department._id
    );

    // Find active clinics, optionally filtered by city.
    const clinicFilter: {
      isActive: boolean;
      city?: { $regex: string; $options: string };
    } = { isActive: true };

    if (input.city) {
      clinicFilter.city = {
        $regex: input.city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    }

    const clinics = await clinicsCollection
      .find(clinicFilter)
      .toArray();

    const activeClinicIds = clinics.map((clinic) => clinic._id);

    if (activeClinicIds.length === 0) {
      sendResponse(res, 200, {
        success: true,
        message: "No active clinics found for the selected location",
        data: [],
        meta: { total: 0 },
      });
      return;
    }

    // Find approved doctors with matching departments and clinics.
    const doctorFilter: {
      verificationStatus: "APPROVED";
      departmentId: { $in: ObjectId[] };
      clinicIds: { $in: ObjectId[] };
      consultationFee?: { $lte: number };
      experienceYears?: { $gte: number };
    } = {
      verificationStatus: "APPROVED",
      departmentId: { $in: departmentIds },
      clinicIds: { $in: activeClinicIds },
    };

    if (input.maxFee !== undefined) {
      doctorFilter.consultationFee = {
        $lte: input.maxFee,
      };
    }

    if (input.minExperience !== undefined) {
      doctorFilter.experienceYears = {
        $gte: input.minExperience,
      };
    }

    const doctors = await doctorsCollection
      .find(doctorFilter)
      .limit(100)
      .toArray();

    if (doctors.length === 0) {
      sendResponse(res, 200, {
        success: true,
        message: "No doctors matched your preferences",
        data: [],
        meta: { total: 0 },
      });
      return;
    }

    const doctorIds = doctors.map((doctor) => doctor._id);
    const userIds = doctors.map((doctor) => doctor.userId);

    // Only show doctors whose accounts are active.
    const users = await usersCollection
      .find({
        _id: { $in: userIds },
        role: "DOCTOR",
        accountStatus: "ACTIVE",
      })
      .project({ name: 1, avatarUrl: 1 })
      .toArray();

    const userMap = new Map(
      users.map((user) => [
        user._id.toString(),
        { name: user.name, avatarUrl: user.avatarUrl ?? null },
      ])
    );

    // Calculate doctor ratings.
    const ratingResults = await reviewsCollection
      .aggregate<{
        _id: ObjectId;
        average: number;
        count: number;
      }>([
        { $match: { doctorId: { $in: doctorIds } } },
        {
          $group: {
            _id: "$doctorId",
            average: { $avg: "$rating" },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray();

    const ratingMap = new Map(
      ratingResults.map((rating) => [
        rating._id.toString(),
        {
          average: Math.round(rating.average * 100) / 100,
          count: rating.count,
        },
      ])
    );

    // Find the next available slot for each doctor.
    const now = new Date();

    const slots = await slotsCollection
      .find({
        doctorId: { $in: doctorIds },
        clinicId: { $in: activeClinicIds },
        status: "AVAILABLE",
        startAt: { $gte: now },
      })
      .sort({ startAt: 1 })
      .limit(500)
      .toArray();

    const nextSlotMap = new Map<string, SlotDocument>();

    for (const slot of slots) {
      const key = slot.doctorId.toString();

      if (!nextSlotMap.has(key)) {
        nextSlotMap.set(key, slot);
      }
    }

    const clinicMap = new Map(
      clinics.map((clinic) => [
        clinic._id.toString(),
        clinic,
      ])
    );

    const departmentMap = new Map(
      departments.map((department) => [
        department._id.toString(),
        department.name,
      ])
    );

    const matches = doctors
      .filter((doctor) => userMap.has(doctor.userId.toString()))
      .map((doctor) => {
        const doctorId = doctor._id.toString();
        const rating = ratingMap.get(doctorId) ?? {
          average: 0,
          count: 0,
        };

        const nextSlot = nextSlotMap.get(doctorId);

        const doctorClinics = doctor.clinicIds
          .map((id) => clinicMap.get(id.toString()))
          .filter((clinic): clinic is ClinicDocument => Boolean(clinic))
          .map((clinic) => ({
            id: clinic._id.toString(),
            name: clinic.name,
            city: clinic.city,
            address: clinic.address,
          }));

        // Ranking: rating 50%, experience 25%, availability 25%.
        const ratingScore = (rating.average / 5) * 50;
        const experienceScore =
          (Math.min(doctor.experienceYears, 20) / 20) * 25;
        const availabilityScore = nextSlot ? 25 : 0;

        const matchScore = Math.round(
          ratingScore + experienceScore + availabilityScore
        );

        return {
          id: doctorId,
          userId: doctor.userId.toString(),
          name: userMap.get(doctor.userId.toString())?.name,
          avatarUrl: userMap.get(doctor.userId.toString())?.avatarUrl ?? null,
          department: departmentMap.get(
            doctor.departmentId.toString()
          ),
          qualifications: doctor.qualifications,
          experienceYears: doctor.experienceYears,
          consultationFee: doctor.consultationFee,
          rating: rating.average,
          reviewCount: rating.count,
          clinics: doctorClinics,
          nextAvailableSlot: nextSlot
            ? {
                id: nextSlot._id.toString(),
                startAt: nextSlot.startAt,
                endAt: nextSlot.endAt,
                clinicId: nextSlot.clinicId.toString(),
              }
            : null,
          matchScore,
        };
      })
      .sort(
        (a, b) =>
          b.matchScore - a.matchScore ||
          a.consultationFee - b.consultationFee
      )
      .slice(0, input.limit);

    sendResponse(res, 200, {
      success: true,
      message: "AI-assisted doctor matching completed",
      data: matches,
      meta: {
        total: matches.length,
        requestedDepartments: input.departmentNames,
        city: input.city ?? null,
      },
    });
  }
);
