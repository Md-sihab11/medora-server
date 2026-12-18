import { z } from "zod";

export const createCheckoutSchema = z.object({
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict();