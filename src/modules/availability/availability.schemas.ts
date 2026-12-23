import { z } from "zod";

const modeSchema = z.enum(["IN_PERSON", "ONLINE"]);

export const createSlotSchema = z.object({
  clinicId: z.string().regex(/^[a-f\\d]{24}$/i),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
  consultationFee: z.number().finite().min(0).max(100000).optional(),
  mode: modeSchema.default("IN_PERSON"),
}).strict().refine((value) => new Date(value.endAt) > new Date(value.startAt), "End time must be after start time");

export const updateSlotSchema = z.object({
  startAt: z.iso.datetime().optional(),
  endAt: z.iso.datetime().optional(),
  consultationFee: z.number().finite().min(0).max(100000).optional(),
  mode: modeSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide a time, fee or consultation mode update");
