import { z } from "zod";

export const createSupportTicketSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(5000),
  category: z.enum(["GENERAL", "BOOKING", "PAYMENT", "ACCOUNT", "DOCTOR"]).default("GENERAL"),
}).strict();

export const updateSupportTicketSchema = z.object({
  status: z.enum(["IN_PROGRESS", "RESOLVED", "CLOSED"]),
}).strict();
