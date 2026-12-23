
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";

import {
  findDoctorByUserId,
  findDoctorById,
  listApprovedDoctors,
  listPendingDoctors,
  countApprovedDoctors,
} from "./doctor.repository.js";

import {
  applyAsDoctor,
  reviewDoctorApplication,
} from "./doctor.service.js";

import {
  toPublicDoctor,
} from "./doctor.types.js";

import {
  findUserById,
  getUsersCollection,
} from "../users/user.repository.js";

import {
  getClinicsCollection,
} from "../clinics/clinic.repository.js";

import {
  searchDoctorsQuerySchema,
} from "./doctor.schemas.js";

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const applyDoctor = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const doctor = await applyAsDoctor(
      req.currentUser.id,
      req.body
    );

    sendResponse(res, 201, {
      success: true,
      message: "Doctor application submitted for review",
      data: {
        id: doctor._id.toString(),
        verificationStatus: doctor.verificationStatus,
      },
    });
  }
);

export const getMyDoctorProfile = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const doctor = await findDoctorByUserId(
      new ObjectId(req.currentUser.id)
    );

    if (!doctor) {
      throw new AppError(404, "Doctor profile not found");
    }
    const user = await findUserById(new ObjectId(req.currentUser.id));

    sendResponse(res, 200, {
      success: true,
      message: "Doctor profile retrieved",
      data: {
        id: doctor._id.toString(),
        verificationStatus: doctor.verificationStatus,
        avatarUrl: user?.avatarUrl ?? null,
        departmentId: doctor.departmentId.toString(),
        clinicIds: doctor.clinicIds.map((id) => id.toString()),
        qualifications: doctor.qualifications,
        experienceYears: doctor.experienceYears,
        consultationFee: doctor.consultationFee,
        bio: doctor.bio,
        licenseNumber: doctor.licenseNumber,
        licenseDocumentUrl: doctor.licenseDocumentUrl ?? null,
        licenseDocumentName: doctor.licenseDocumentName ?? null,
        verificationNote: doctor.verificationNote,
      },
    });
  }
);

export const getPendingDoctors = asyncHandler(
  async (_req: Request, res: Response) => {
    const doctors = await listPendingDoctors();

    const data = await Promise.all(
      doctors.map(async (doctor) => {
        const user = await findUserById(doctor.userId);

        return {
          id: doctor._id.toString(),
          name: user?.name ?? "Unknown",
          avatarUrl: user?.avatarUrl ?? null,
          email: user?.email ?? null,
          departmentId: doctor.departmentId.toString(),
          clinicIds: doctor.clinicIds.map((id) => id.toString()),
          qualifications: doctor.qualifications,
          experienceYears: doctor.experienceYears,
          consultationFee: doctor.consultationFee,
          bio: doctor.bio,
          licenseNumber: doctor.licenseNumber,
          licenseDocumentUrl: doctor.licenseDocumentUrl ?? null,
          licenseDocumentName: doctor.licenseDocumentName ?? null,
          verificationStatus: doctor.verificationStatus,
          createdAt: doctor.createdAt,
        };
      })
    );

    sendResponse(res, 200, {
      success: true,
      message: "Pending applications retrieved",
      data,
    });
  }
);

export const reviewDoctor = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const body = req.body as {
      status: "APPROVED" | "REJECTED";
      note?: string | null;
    };

    const doctorId = getRouteParam(req.params.id);

    if (!doctorId) {
      throw new AppError(400, "Invalid doctor id");
    }

    const doctor = await reviewDoctorApplication(
      doctorId,
      req.currentUser.id,
      body.status,
      body.note ?? null
    );

    sendResponse(res, 200, {
      success: true,
      message: "Doctor application reviewed",
      data: {
        id: doctor._id.toString(),
        verificationStatus: doctor.verificationStatus,
        reviewedAt: doctor.reviewedAt,
      },
    });
  }
);

export const searchDoctors = asyncHandler(
  async (req: Request, res: Response) => {
    const parsed = searchDoctorsQuerySchema.safeParse(
      req.query
    );

    if (!parsed.success) {
      throw new AppError(
        400,
        parsed.error.issues[0]?.message ??
          "Invalid doctor search filters"
      );
    }

    const {
      q,
      departmentId,
      clinicId,
      city,
      minFee,
      maxFee,
      minExperience,
      maxExperience,
      sort,
      page,
      limit,
    } = parsed.data;

    const filter: {
      departmentId?: ObjectId;
      clinicId?: ObjectId;
      cityClinicIds?: ObjectId[];
      userIds?: ObjectId[];
      searchText?: string;
      minFee?: number;
      maxFee?: number;
      minExperience?: number;
      maxExperience?: number;
      sort: "fee-low" | "fee-high" | "experience" | "newest";
      skip: number;
      limit: number;
    } = {
      sort,
      skip: (page - 1) * limit,
      limit,
    };

    if (departmentId) {
      filter.departmentId = new ObjectId(departmentId);
    }

    if (clinicId) {
      filter.clinicId = new ObjectId(clinicId);
    }

    if (minFee !== undefined) {
      filter.minFee = minFee;
    }

    if (maxFee !== undefined) {
      filter.maxFee = maxFee;
    }

    if (minExperience !== undefined) {
      filter.minExperience = minExperience;
    }

    if (maxExperience !== undefined) {
      filter.maxExperience = maxExperience;
    }

    if (q) {
      filter.searchText = q;

      const escapedQuery = escapeRegex(q);

      const matchingUsers = await getUsersCollection()
        .find({
          role: "DOCTOR",
          accountStatus: "ACTIVE",
          name: {
            $regex: escapedQuery,
            $options: "i",
          },
        })
        .project({ _id: 1 })
        .toArray();

      filter.userIds = matchingUsers.map(
        (user) => user._id
      );
    }

    if (city) {
      const escapedCity = escapeRegex(city);

      const matchingClinics = await getClinicsCollection()
        .find({
          isActive: true,
          city: {
            $regex: `^${escapedCity}$`,
            $options: "i",
          },
        })
        .project({ _id: 1 })
        .toArray();

      const cityClinicIds = matchingClinics.map(
        (clinic) => clinic._id
      );

      if (cityClinicIds.length === 0) {
        sendResponse(res, 200, {
          success: true,
          message: "Doctors retrieved",
          data: [],
          meta: {
            page,
            limit,
            total: 0,
            pages: 0,
          },
        });

        return;
      }

      filter.cityClinicIds = cityClinicIds;
    }

    const [doctors, total] = await Promise.all([
      listApprovedDoctors(filter),
      countApprovedDoctors(filter),
    ]);

    const data = await Promise.all(
      doctors.map(async (doctor) => {
        const user = await findUserById(doctor.userId);

        return user
          ? toPublicDoctor(doctor, user.name, user.avatarUrl ?? null)
          : null;
      })
    );

    sendResponse(res, 200, {
      success: true,
      message: "Doctors retrieved",
      data: data.filter((item) => item !== null),
      meta: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  }
);


export const getDoctorById = asyncHandler(
  async (req: Request, res: Response) => {
    const doctorId = getRouteParam(req.params.id);

    if (!doctorId || !ObjectId.isValid(doctorId)) {
      throw new AppError(400, "Invalid doctor id");
    }

    const doctor = await findDoctorById(new ObjectId(doctorId));

    if (!doctor || doctor.verificationStatus !== "APPROVED") {
      throw new AppError(404, "Doctor not found");
    }

    const user = await findUserById(doctor.userId);

    if (!user || user.role !== "DOCTOR" || user.accountStatus !== "ACTIVE") {
      throw new AppError(404, "Doctor not found");
    }

    sendResponse(res, 200, {
      success: true,
      message: "Doctor profile retrieved",
      data: toPublicDoctor(doctor, user.name, user.avatarUrl ?? null),
    });
  }
);
