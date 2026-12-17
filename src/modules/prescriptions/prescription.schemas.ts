import { z } from "zod";
export const createPrescriptionSchema = z.object({
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i),
  diagnosisNotes: z.string().trim().min(2).max(2000),
  medicines: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    dosage: z.string().trim().min(1).max(80),
    frequency: z.string().trim().min(1).max(100),
    duration: z.string().trim().min(1).max(80),
    instructions: z.string().trim().max(300).default(""),
  }).strict()).max(30),
  advice: z.string().trim().max(2000).default(""),
}).strict();
