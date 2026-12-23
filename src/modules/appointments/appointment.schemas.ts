import { z } from "zod";

const objectId = z.string().regex(/^[a-f\\d]{24}$/i);

export const bookAppointmentSchema = z.object({
  slotId: objectId,
  reason: z.string().trim().min(5).max(1000),
}).strict();

export const appointmentStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]),
}).strict();

export const attendanceSchema = z.object({
  attendanceStatus: z.enum(["PRESENT", "NO_SHOW"]),
}).strict();

export const consultationNotesSchema = z.object({
  consultationNotes: z.string().trim().max(8000),
}).strict();
