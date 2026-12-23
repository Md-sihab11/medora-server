import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { findDoctorById, getDoctorsCollection } from "../doctors/doctor.repository.js";
import { findUserById, getUsersCollection } from "../users/user.repository.js";

type FavoriteDocument = {
  _id: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  createdAt: Date;
};

const collection = () => getDatabase().collection<FavoriteDocument>("favorites");

export const ensureFavoritesIndexes = async (): Promise<void> => {
  await collection().createIndex({ patientId: 1, doctorId: 1 }, { unique: true, name: "favorites_patient_doctor_unique" });
  await collection().createIndex({ patientId: 1, createdAt: -1 }, { name: "favorites_patient_created" });
};

export const listMyFavorites = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const patientId = new ObjectId(req.currentUser.id);
  const saved = await collection().find({ patientId }).sort({ createdAt: -1 }).limit(100).toArray();
  const doctorIds = saved.map((item) => item.doctorId);
  const doctors = doctorIds.length
    ? await getDoctorsCollection().find({ _id: { $in: doctorIds }, verificationStatus: "APPROVED" }).toArray()
    : [];
  const users = doctors.length
    ? await getUsersCollection().find({ _id: { $in: doctors.map((item) => item.userId) }, role: "DOCTOR", accountStatus: "ACTIVE" }, { projection: { name: 1, avatarUrl: 1 } }).toArray()
    : [];
  const usersById = new Map(users.map((item) => [item._id.toString(), item]));
  const cards = saved.flatMap((favorite) => {
    const doctor = doctors.find((item) => item._id.equals(favorite.doctorId));
    const user = doctor ? usersById.get(doctor.userId.toString()) : null;
    if (!doctor || !user) return [];
    return [{
      id: doctor._id.toString(),
      name: user.name,
      avatarUrl: user.avatarUrl ?? null,
      departmentId: doctor.departmentId.toString(),
      clinicIds: doctor.clinicIds.map((id) => id.toString()),
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      consultationFee: doctor.consultationFee,
      bio: doctor.bio,
      savedAt: favorite.createdAt,
    }];
  });
  sendResponse(res, 200, { success: true, message: "Saved specialists retrieved", data: cards });
});

export const saveFavorite = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctorId = req.params.doctorId;
  if (typeof doctorId !== "string" || !ObjectId.isValid(doctorId)) throw new AppError(400, "Invalid doctor ID");
  const doctor = await findDoctorById(new ObjectId(doctorId));
  if (!doctor || doctor.verificationStatus !== "APPROVED") throw new AppError(404, "Approved doctor not found");
  const doctorUser = await findUserById(doctor.userId);
  if (!doctorUser || doctorUser.role !== "DOCTOR" || doctorUser.accountStatus !== "ACTIVE") throw new AppError(404, "Approved doctor not found");
  try {
    await collection().insertOne({
      _id: new ObjectId(),
      patientId: new ObjectId(req.currentUser.id),
      doctorId: doctor._id,
      createdAt: new Date(),
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new AppError(409, "This specialist is already saved");
    }
    throw error;
  }
  sendResponse(res, 201, { success: true, message: "Specialist saved", data: { doctorId } });
});

export const removeFavorite = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const doctorId = req.params.doctorId;
  if (typeof doctorId !== "string" || !ObjectId.isValid(doctorId)) throw new AppError(400, "Invalid doctor ID");
  await collection().deleteOne({ patientId: new ObjectId(req.currentUser.id), doctorId: new ObjectId(doctorId) });
  sendResponse(res, 200, { success: true, message: "Specialist removed from saved list", data: { doctorId } });
});
