import { z } from "zod";

export const updateUserStatusSchema = z.object({
  accountStatus: z.enum(["ACTIVE", "SUSPENDED"]),
}).strict();

export const updateUserRoleSchema = z.object({
  role: z.enum(["PATIENT", "DOCTOR"]),
}).strict();
