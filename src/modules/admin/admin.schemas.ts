import { z } from "zod";

export const updateUserStatusSchema = z.object({
  accountStatus: z.enum(["ACTIVE", "SUSPENDED"]),
}).strict();

export const updateUserRoleSchema = z.object({
  role: z.enum(["PATIENT", "DOCTOR"]),
}).strict();


export const updateContactMessageSchema = z.object({
  status: z.enum(["NEW", "IN_REVIEW", "RESOLVED"]).optional(),
  adminReply: z.string().trim().max(3000).nullable().optional(),
}).strict().refine((value) => value.status !== undefined || value.adminReply !== undefined, "Provide a status or reply");
