import { z } from "zod";

export const assistantChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }).strict()
    )
    .min(1)
    .max(10),
}).strict();
