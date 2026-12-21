import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";
import { getDepartmentsCollection } from "../departments/department.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import type { ApplyDoctorInput } from "./doctor.service-types.js";
import {
  findDoctorById,
  findDoctorByUserId,
  getDoctorsCollection,
  insertDoctor,
  updateDoctorReview,
  updateRejectedDoctorApplication,
} from "./doctor.repository.js";
import type { DoctorDocument } from "./doctor.types.js";

const validateApplicationReferences = async (input: ApplyDoctorInput) => {
  const departmentId = new ObjectId(input.departmentId);
  const department = await getDepartmentsCollection().findOne({
    _id: departmentId,
    isActive: true,
  });

  if (!department) throw new AppError(400, "Selected department is unavailable");

  const clinicIds = input.clinicIds.map((id) => new ObjectId(id));
  const uniqueClinicIds = new Set(clinicIds.map((id) => id.toString()));

  if (uniqueClinicIds.size !== clinicIds.length) {
    throw new AppError(400, "Clinic selections must not contain duplicates");
  }

  const clinics = await getClinicsCollection()
    .find({ _id: { $in: clinicIds }, isActive: true })
    .toArray();

  if (clinics.length !== clinicIds.length) {
    throw new AppError(400, "One or more selected clinics are unavailable");
  }

  return { departmentId, clinicIds };
};

export const applyAsDoctor = async (
  userId: string,
  input: ApplyDoctorInput
): Promise<DoctorDocument> => {
  const userObjectId = new ObjectId(userId);
  const [existing, user, references] = await Promise.all([
    findDoctorByUserId(userObjectId),
    getUsersCollection().findOne({ _id: userObjectId }),
    validateApplicationReferences(input),
  ]);

  if (!user) throw new AppError(404, "User account not found");

  if (existing && existing.verificationStatus !== "REJECTED") {
    throw new AppError(409, "A doctor application already exists for this account");
  }

  const now = new Date();
  const applicationFields = {
    departmentId: references.departmentId,
    clinicIds: references.clinicIds,
    qualifications: input.qualifications,
    experienceYears: input.experienceYears,
    consultationFee: input.consultationFee,
    bio: input.bio,
    licenseNumber: input.licenseNumber.trim(),
  };

  if (existing) {
    if (user.role !== "DOCTOR") {
      throw new AppError(409, "Doctor account role is inconsistent. Contact support");
    }

    const resubmitted = await updateRejectedDoctorApplication(
      existing._id,
      userObjectId,
      applicationFields
    );

    if (!resubmitted) {
      throw new AppError(409, "Doctor application changed. Refresh and try again");
    }

    return resubmitted;
  }

  if (user.role !== "PATIENT" && user.role !== "DOCTOR") {
    throw new AppError(403, "Only patient or doctor accounts can submit a doctor application");
  }

  let doctor: DoctorDocument;

  try {
    doctor = await insertDoctor({
      userId: userObjectId,
      ...applicationFields,
      verificationStatus: "PENDING_REVIEW",
      verificationNote: null,
      createdAt: now,
      updatedAt: now,
      reviewedAt: null,
      reviewedBy: null,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new AppError(409, "A doctor application already exists for this account");
    }
    throw error;
  }

  if (user.role === "PATIENT") {
    const promotion = await getUsersCollection().updateOne(
      { _id: userObjectId, role: "PATIENT" },
      { $set: { role: "DOCTOR", updatedAt: now } }
    );

    if (promotion.matchedCount === 0) {
      await getDoctorsCollection().deleteOne({ _id: doctor._id });
      throw new AppError(409, "Account changed while submitting the doctor application");
    }
  }

  return doctor;
};

export const ensureApprovedDoctor = async (userId: string): Promise<DoctorDocument> => {
  if (!ObjectId.isValid(userId)) throw new AppError(401, "Invalid doctor session");
  const doctor = await findDoctorByUserId(new ObjectId(userId));

  if (!doctor || doctor.verificationStatus !== "APPROVED") {
    throw new AppError(403, "An approved doctor profile is required");
  }

  return doctor;
};

export const reviewDoctorApplication = async (
  doctorId: string,
  reviewerId: string,
  status: "APPROVED" | "REJECTED",
  note: string | null
): Promise<DoctorDocument> => {
  if (!ObjectId.isValid(doctorId) || !ObjectId.isValid(reviewerId)) {
    throw new AppError(400, "Invalid doctor or reviewer id");
  }

  const current = await updateDoctorReview(
    new ObjectId(doctorId),
    status,
    new ObjectId(reviewerId),
    note
  );

  if (!current) throw new AppError(404, "Pending doctor application not found");
  return current;
};
