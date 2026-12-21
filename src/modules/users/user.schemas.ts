import { z } from "zod";

const optionalPhone = z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, "Enter a valid phone number").nullable().optional();
const optionalUrl = z.string().url().refine((value) => value.startsWith("https://"), "Avatar URL must use HTTPS").nullable().optional();

export const updateMyProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: optionalPhone,
  bio: z.string().trim().max(500).optional(),
  address: z.string().trim().max(250).optional(),
  city: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  avatarUrl: optionalUrl,
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");
