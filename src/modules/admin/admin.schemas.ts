import { z } from "zod";
export const updateUserStatusSchema = z.object({ accountStatus: z.enum(["ACTIVE", "SUSPENDED"]) }).strict();
