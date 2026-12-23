import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";
import { getDepartmentsCollection } from "../departments/department.repository.js";
import { getUsersCollection } from "../users/user.repository.js";
import type { ApplyDoctorInput } from "./doctor.service-types.js";
import { findDoctorById, findDoctorByUserId, getDoctorsCollection, insertDoctor, updateDoctorReview } from "./doctor.repository.js";
import type { DoctorDocument } from "./doctor.types.js";

export const applyAsDoctor = async (userId: string, input: ApplyDoctorInput): Promise<DoctorDocument> => {
  const userObjectId = new ObjectId(userId);
  const existing = await findDoctorByUserId(userObjectId);
  if (existing) throw new AppError(409, "A doctor application already exists for this account");
  const departmentId = new ObjectId(input.departmentId);
  const department = await getDepartmentsCollection().findOne({ _id: departmentId, isActive: true, imageUrl: { $regex: "^https://" } });
  if (!department) throw new AppError(400, "Selected department is unavailable or missing its required card image");
  const clinicIds = input.clinicIds.map((id) => new ObjectId(id));
  const clinics = await getClinicsCollection().find({
    _id: { $in: clinicIds },
    isActive: true,
    logoUrl: { $regex: "^https://" },
    coverImageUrl: { $regex: "^https://" },
  }).toArray();
  if (clinics.length !== clinicIds.length) throw new AppError(400, "One or more selected clinics are unavailable or missing required card images");
  const user = await getUsersCollection().findOne({ _id: userObjectId });
  if (!user || user.role !== "PATIENT") throw new AppError(403, "Only patient accounts can apply as doctors");
  if (!user.avatarUrl || !user.avatarUrl.startsWith("https://")) {
    throw new AppError(400, "Upload a professional profile photo before applying as a doctor");
  }
  const now = new Date();
  let doctor: DoctorDocument;
  try {
    doctor = await insertDoctor({
      userId: userObjectId, departmentId, clinicIds, qualifications: input.qualifications,
      experienceYears: input.experienceYears, consultationFee: input.consultationFee,
      bio: input.bio, licenseNumber: input.licenseNumber,
      licenseDocumentUrl: input.licenseDocumentUrl,
      licenseDocumentName: input.licenseDocumentName,
      verificationStatus: "PENDING_REVIEW", verificationNote: null,
      createdAt: now, updatedAt: now, reviewedAt: null, reviewedBy: null,
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new AppError(409, "A doctor application already exists for this account");
    throw error;
  }
  const promotion = await getUsersCollection().updateOne({ _id: userObjectId, role: "PATIENT" }, { $set: { role: "DOCTOR", updatedAt: now } });
  if (promotion.matchedCount === 0) {
    await getDoctorsCollection().deleteOne({ _id: doctor._id });
    throw new AppError(409, "Account changed while submitting the doctor application");
  }
  return doctor;
};

export const ensureApprovedDoctor = async (userId: string): Promise<DoctorDocument> => {
  const doctor = await findDoctorByUserId(new ObjectId(userId));
  if (!doctor || doctor.verificationStatus !== "APPROVED") throw new AppError(403, "An approved doctor profile is required");
  return doctor;
};

export const reviewDoctorApplication = async (
  doctorId: string, reviewerId: string, status: "APPROVED" | "REJECTED", note: string | null
): Promise<DoctorDocument> => {
  if (!ObjectId.isValid(doctorId)) throw new AppError(400, "Invalid doctor id");
  const doctorObjectId = new ObjectId(doctorId);
  if (status === "APPROVED") {
    const doctor = await findDoctorById(doctorObjectId);
    if (!doctor) throw new AppError(404, "Pending doctor application not found");
    const user = await getUsersCollection().findOne({ _id: doctor.userId });
    if (!user?.avatarUrl || !user.avatarUrl.startsWith("https://")) {
      throw new AppError(400, "Doctor must have a valid profile photo before approval");
    }
  }
  const current = await updateDoctorReview(doctorObjectId, status, new ObjectId(reviewerId), note);
  if (!current) throw new AppError(404, "Pending doctor application not found");
  return current;
};
