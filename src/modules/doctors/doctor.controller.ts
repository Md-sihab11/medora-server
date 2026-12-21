import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import {
  countApprovedDoctors,
  countPendingDoctors,
  findDoctorByUserId,
  listApprovedDoctors,
  listFeaturedDoctors,
  listPendingDoctors,
} from "./doctor.repository.js";
import { applyAsDoctor, reviewDoctorApplication } from "./doctor.service.js";
import { toPublicDoctor } from "./doctor.types.js";
import { getUsersCollection } from "../users/user.repository.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";

const optionalNumber = (
  value: unknown,
  field: string,
  options: { integer?: boolean } = {}
): number | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim() === "") {
    throw new AppError(400, `${field} must be a valid number`);
  }

  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed < 0 ||
    (options.integer && !Number.isInteger(parsed))
  ) {
    throw new AppError(400, `${field} must be a non-negative ${options.integer ? "integer" : "number"}`);
  }

  return parsed;
};

export const applyDoctor = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await applyAsDoctor(req.currentUser.id, req.body);
  const wasResubmitted = Boolean(doctor.reviewedAt === null && doctor.createdAt.getTime() !== doctor.updatedAt.getTime());

  sendResponse(res, 201, {
    success: true,
    message: wasResubmitted
      ? "Doctor application resubmitted for review"
      : "Doctor application submitted for review",
    data: { id: doctor._id.toString(), verificationStatus: doctor.verificationStatus },
  });
});

export const getMyDoctorProfile = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctor = await findDoctorByUserId(new ObjectId(req.currentUser.id));
  if (!doctor) throw new AppError(404, "Doctor profile not found");

  sendResponse(res, 200, {
    success: true,
    message: "Doctor profile retrieved",
    data: {
      id: doctor._id.toString(),
      verificationStatus: doctor.verificationStatus,
      departmentId: doctor.departmentId.toString(),
      clinicIds: doctor.clinicIds.map((id) => id.toString()),
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      consultationFee: doctor.consultationFee,
      bio: doctor.bio,
      licenseNumber: doctor.licenseNumber,
      verificationNote: doctor.verificationNote,
      reviewedAt: doctor.reviewedAt,
      createdAt: doctor.createdAt,
      updatedAt: doctor.updatedAt,
    },
  });
});

export const getPendingDoctors = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 50 });
  const [doctors, total] = await Promise.all([
    listPendingDoctors(pagination),
    countPendingDoctors(),
  ]);

  const users = doctors.length
    ? await getUsersCollection()
        .find({ _id: { $in: doctors.map((doctor) => doctor.userId) } })
        .project<{ _id: ObjectId; name: string; email: string }>({
          _id: 1,
          name: 1,
          email: 1,
        })
        .toArray()
    : [];
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));

  const data = doctors.map((doctor) => {
    const user = usersById.get(doctor.userId.toString());
    return {
      id: doctor._id.toString(),
      name: user?.name ?? "Unknown",
      email: user?.email ?? null,
      departmentId: doctor.departmentId.toString(),
      clinicIds: doctor.clinicIds.map((id) => id.toString()),
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      consultationFee: doctor.consultationFee,
      bio: doctor.bio,
      licenseNumber: doctor.licenseNumber,
      verificationStatus: doctor.verificationStatus,
      createdAt: doctor.createdAt,
    };
  });

  sendResponse(res, 200, {
    success: true,
    message: "Pending applications retrieved",
    data,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

export const reviewDoctor = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const body = req.body as { status: "APPROVED" | "REJECTED"; note?: string | null };
  const doctorId = getRouteParam(req.params.id);
  if (!doctorId) throw new AppError(400, "Invalid doctor id");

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
});

export const getFeaturedDoctors = asyncHandler(async (req: Request, res: Response) => {
  const requestedLimit = req.query.limit === undefined ? 8 : Number(req.query.limit);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 20) {
    throw new AppError(400, "limit must be an integer between 1 and 20");
  }

  const doctors = await listFeaturedDoctors(requestedLimit);
  sendResponse(res, 200, {
    success: true,
    message: "Featured specialists retrieved",
    data: doctors.map((doctor) => ({
      id: doctor._id.toString(),
      userId: doctor.userId.toString(),
      name: doctor.name,
      departmentId: doctor.departmentId.toString(),
      clinicIds: doctor.clinicIds.map((id) => id.toString()),
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      consultationFee: doctor.consultationFee,
      bio: doctor.bio,
      rating: doctor.rating,
      reviewCount: doctor.reviewCount,
      createdAt: doctor.createdAt,
    })),
  });
});

export const searchDoctors = asyncHandler(async (req: Request, res: Response) => {
  const department = typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;
  const clinic = typeof req.query.clinicId === "string" ? req.query.clinicId : undefined;
  const city = typeof req.query.city === "string"
    ? req.query.city.trim().slice(0, 80)
    : typeof req.query.location === "string"
      ? req.query.location.trim().slice(0, 80)
      : "";
  const queryText = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";

  if ((department && !ObjectId.isValid(department)) || (clinic && !ObjectId.isValid(clinic))) {
    throw new AppError(400, "Invalid filter id");
  }

  const minFee = optionalNumber(req.query.minFee, "minFee");
  const maxFee = optionalNumber(req.query.maxFee, "maxFee");
  const minExperience = optionalNumber(req.query.minExperience, "minExperience", { integer: true });

  if (minFee !== undefined && maxFee !== undefined && minFee > maxFee) {
    throw new AppError(400, "minFee cannot be greater than maxFee");
  }

  const sortValue = typeof req.query.sort === "string" ? req.query.sort : "newest";
  if (!["newest", "fee-low", "fee-high", "experience"].includes(sortValue)) {
    throw new AppError(400, "Invalid sort option");
  }

  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 50 });
  const filter: {
    departmentId?: ObjectId;
    clinicId?: ObjectId;
    userIds?: ObjectId[];
    minFee?: number;
    maxFee?: number;
    minExperience?: number;
    sort?: "fee-low" | "fee-high" | "experience" | "newest";
    skip: number;
    limit: number;
  } = {
    skip: pagination.skip,
    limit: pagination.limit,
    sort: sortValue as "fee-low" | "fee-high" | "experience" | "newest",
  };

  if (department) filter.departmentId = new ObjectId(department);
  if (clinic) filter.clinicId = new ObjectId(clinic);
  if (city) {
    const escapedCity = city.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\  if (department) filter.departmentId = new ObjectId(department);
  if (clinic) filter.clinicId = new ObjectId(clinic);");
    const cityClinics = await getClinicsCollection()
      .find({ isActive: true, city: { $regex: escapedCity, $options: "i" } })
      .project<{ _id: ObjectId }>({ _id: 1 })
      .limit(100)
      .toArray();
    filter.clinicIds = cityClinics.map((item) => item._id);
    if (filter.clinicIds.length === 0) {
      sendResponse(res, 200, {
        success: true,
        message: "Doctors retrieved",
        data: [],
        meta: { page: pagination.page, limit: pagination.limit, total: 0, pages: 0 },
      });
      return;
    }
  }
  if (minFee !== undefined) filter.minFee = minFee;
  if (maxFee !== undefined) filter.maxFee = maxFee;
  if (minExperience !== undefined) filter.minExperience = minExperience;

  const userFilter: {
    role: "DOCTOR";
    accountStatus: "ACTIVE";
    name?: { $regex: string; $options: "i" };
  } = { role: "DOCTOR", accountStatus: "ACTIVE" };

  if (queryText) {
    const escaped = queryText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    userFilter.name = { $regex: escaped, $options: "i" };
  }

  const matchingUsers = await getUsersCollection()
    .find(userFilter)
    .project<{ _id: ObjectId; name: string }>({ _id: 1, name: 1 })
    .toArray();

  filter.userIds = matchingUsers.map((user) => user._id);
  if (filter.userIds.length === 0) {
    sendResponse(res, 200, {
      success: true,
      message: "Doctors retrieved",
      data: [],
      meta: { page: pagination.page, limit: pagination.limit, total: 0, pages: 0 },
    });
    return;
  }

  const [doctors, total] = await Promise.all([
    listApprovedDoctors(filter),
    countApprovedDoctors(filter),
  ]);
  const namesByUserId = new Map(
    matchingUsers.map((user) => [user._id.toString(), user.name])
  );
  const data = doctors
    .map((doctor) => {
      const name = namesByUserId.get(doctor.userId.toString());
      return name ? toPublicDoctor(doctor, name) : null;
    })
    .filter((item) => item !== null);

  sendResponse(res, 200, {
    success: true,
    message: "Doctors retrieved",
    data,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});
