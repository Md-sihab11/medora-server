
import { z } from "zod";

export const createSupportTicketSchema = z.object({
  subject: z.string().trim().min(5).max(120),
  category: z.enum([
    "GENERAL",
    "BILLING",
    "APPOINTMENT",
    "TECHNICAL",
    "OTHER",
  ]),
  message: z.string().trim().min(10).max(3000),
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict();

export const updateSupportTicketSchema = z.object({
  status: z.enum([
    "OPEN",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
  ]).optional(),
  adminReply: z.string().trim().min(2).max(3000).nullable().optional(),
}).strict().refine(
  (data) => data.status !== undefined || data.adminReply !== undefined,
  { message: "At least one field must be provided" }
);
