import { z } from "zod";

export const triageSchema = z.object({
  symptoms: z.string().trim().min(10).max(3000),
  age: z.number().int().min(0).max(120).optional(),
  duration: z.string().trim().max(120).optional(),
}).strict();

export const matchDoctorsSchema = z.object({
  departmentNames: z
    .array(z.string().trim().min(2).max(80))
    .min(1)
    .max(3),
  city: z.string().trim().min(2).max(100).optional(),
  maxFee: z.number().positive().max(100000).optional(),
  minExperience: z.number().int().min(0).max(80).optional(),
  limit: z.number().int().min(1).max(20).default(10),
}).strict();