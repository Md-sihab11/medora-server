import { z } from "zod";
export const triageSchema = z.object({
  symptoms: z.string().trim().min(10).max(3000),
  age: z.number().int().min(0).max(120).optional(),
  duration: z.string().trim().max(120).optional(),
}).strict();
