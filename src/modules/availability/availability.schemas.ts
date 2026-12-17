import { z } from "zod";
export const createSlotSchema = z.object({
  clinicId: z.string().regex(/^[a-f\d]{24}$/i),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
}).strict().refine((value) => new Date(value.endAt) > new Date(value.startAt), "End time must be after start time");

export const updateSlotSchema = z.object({
  startAt: z.iso.datetime().optional(),
  endAt: z.iso.datetime().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide a new start or end time");
