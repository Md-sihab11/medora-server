import { z } from "zod";

export const applyDoctorSchema = z.object({
  departmentId: z.string().regex(/^[a-f\d]{24}$/i),
  clinicIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(10),
  qualifications: z.array(z.string().trim().min(2).max(120)).min(1).max(10),
  experienceYears: z.number().int().min(0).max(60),
  consultationFee: z.number().min(0).max(100000),
  bio: z.string().trim().min(20).max(2000),
  licenseNumber: z.string().trim().min(3).max(100),
}).strict();

export const reviewDoctorSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  note: z.string().trim().max(1000).nullable().optional(),
}).strict();
