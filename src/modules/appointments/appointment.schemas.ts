import { z } from "zod";
export const bookAppointmentSchema = z.object({
  slotId: z.string().regex(/^[a-f\d]{24}$/i),
  reason: z.string().trim().min(5).max(1000),
}).strict();
export const appointmentStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]),
}).strict();
