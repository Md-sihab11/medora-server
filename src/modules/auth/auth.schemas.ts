import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must contain at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z.string().min(8, "Password must contain at least 8 characters").max(128),
  avatarUrl: z.string().url().refine((value) => value.startsWith("https://"), "Avatar URL must use HTTPS").optional(),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z.string().min(1, "Password is required").max(128),
  role: z.enum(["PATIENT", "DOCTOR", "ADMIN"]).optional(),
}).strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
