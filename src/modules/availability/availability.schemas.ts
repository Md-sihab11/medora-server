import { z } from "zod";

export const createSlotSchema = z.object({
  clinicId: z.string().regex(/^[a-f\d]{24}$/i),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
  consultationFee: z.number().min(10).max(500000),
  consultationMode: z.enum(["IN_PERSON", "ONLINE"]),
}).strict().refine(
  (value) => new Date(value.endAt) > new Date(value.startAt),
  "End time must be after start time"
);

export const updateSlotSchema = z.object({
  startAt: z.iso.datetime().optional(),
  endAt: z.iso.datetime().optional(),
  consultationFee: z.number().min(10).max(500000).optional(),
  consultationMode: z.enum(["IN_PERSON", "ONLINE"]).optional(),
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one slot field to update"
);
