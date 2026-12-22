import { z } from "zod";

const name = z.string().trim().min(2).max(120);
const description = z.string().trim().max(1000);
const address = z.string().trim().min(5).max(250);
const city = z.string().trim().min(2).max(100);
const phone = z.string().trim().min(5).max(25);
const imageUrl = z.string().url().refine((value) => value.startsWith("https://"), "Image URL must use HTTPS");

export const createClinicSchema = z.object({
  name,
  description: description.default(""),
  address,
  city,
  phone,
  logoUrl: imageUrl,
  coverImageUrl: imageUrl,
}).strict();

export const updateClinicSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  address: address.optional(),
  city: city.optional(),
  phone: phone.optional(),
  logoUrl: imageUrl.optional(),
  coverImageUrl: imageUrl.optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");
