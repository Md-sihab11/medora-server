import { z } from "zod";

export const createContactMessageSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(5).max(120),
  message: z.string().trim().min(10).max(3000),
}).strict();

export const updateContactMessageSchema = z.object({
  status: z.enum(["NEW", "IN_REVIEW", "RESOLVED"]).optional(),
  adminReply: z.string().trim().max(3000).nullable().optional(),
}).strict().refine((value) => value.status !== undefined || value.adminReply !== undefined, "Provide a status or reply");

export type CreateContactMessageInput = z.infer<typeof createContactMessageSchema>;
