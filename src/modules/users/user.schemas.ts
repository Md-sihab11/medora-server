import { z } from "zod";

const avatarUrl = z.string().url("Please provide a valid avatar URL").refine(
  (value) => value.startsWith("https://"),
  "Avatar URL must use HTTPS"
);

export const updateMyProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name cannot exceed 80 characters")
      .optional(),

    phone: z
      .string()
      .trim()
      .min(7, "Phone number must be at least 7 characters")
      .max(20, "Phone number cannot exceed 20 characters")
      .nullable()
      .optional(),

    bio: z
      .string()
      .trim()
      .min(1)
      .max(500, "Bio cannot exceed 500 characters")
      .nullable()
      .optional(),

    avatarUrl: avatarUrl.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field is required",
  });
