import { z } from "zod";
export const createReviewSchema = z.object({
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(""),
}).strict();
