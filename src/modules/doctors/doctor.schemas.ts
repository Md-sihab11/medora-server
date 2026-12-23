import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

const queryNumber = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (value === "") return Number.NaN;
    return Number(value);
  },
  z.number().finite().optional()
);

const pageSchema = z.preprocess(
  (value) => (value === undefined ? 1 : Number(value)),
  z.number().int().min(1).max(100000)
);

const limitSchema = z.preprocess(
  (value) => (value === undefined ? 20 : Number(value)),
  z.number().int().min(1).max(50)
);

export const applyDoctorSchema = z
  .object({
    departmentId: objectIdSchema,
    clinicIds: z.array(objectIdSchema).min(1).max(10),
    qualifications: z
      .array(z.string().trim().min(2).max(120))
      .min(1)
      .max(10),
    experienceYears: z.number().int().min(0).max(60),
    consultationFee: z.number().min(0).max(100000),
    bio: z.string().trim().min(20).max(2000),
    licenseNumber: z.string().trim().min(3).max(100),
    licenseDocumentUrl: z.string().url().refine((value) => value.startsWith("https://"), "License document must use HTTPS"),
    licenseDocumentName: z.string().trim().min(3).max(160),
  })
  .strict();

export const reviewDoctorSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const searchDoctorsQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(80).optional(),

    departmentId: objectIdSchema.optional(),
    clinicId: objectIdSchema.optional(),

    city: z.string().trim().min(2).max(100).optional(),

    minFee: queryNumber,
    maxFee: queryNumber,

    minExperience: queryNumber,
    maxExperience: queryNumber,

    sort: z
      .enum(["newest", "fee-low", "fee-high", "experience"])
      .default("newest"),

    page: pageSchema,
    limit: limitSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.minFee !== undefined &&
      data.maxFee !== undefined &&
      data.minFee > data.maxFee
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxFee"],
        message: "Maximum fee must be greater than or equal to minimum fee",
      });
    }

    if (
      data.minExperience !== undefined &&
      (!Number.isInteger(data.minExperience) || data.minExperience < 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["minExperience"],
        message: "Minimum experience must be a non-negative integer",
      });
    }

    if (
      data.maxExperience !== undefined &&
      (!Number.isInteger(data.maxExperience) || data.maxExperience < 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxExperience"],
        message: "Maximum experience must be a non-negative integer",
      });
    }

    if (
      data.minExperience !== undefined &&
      data.maxExperience !== undefined &&
      data.minExperience > data.maxExperience
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxExperience"],
        message:
          "Maximum experience must be greater than or equal to minimum experience",
      });
    }

    if (
      data.minFee !== undefined &&
      data.minFee < 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["minFee"],
        message: "Minimum fee cannot be negative",
      });
    }

    if (
      data.maxFee !== undefined &&
      data.maxFee < 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxFee"],
        message: "Maximum fee cannot be negative",
      });
    }
  });
