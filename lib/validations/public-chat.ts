import { z } from "zod";

export const publicChatSchema = z.object({
  slug: z.string().min(1).max(100),
  conversationId: z.string().optional(),
  messages: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(["user", "assistant", "system"]),
        parts: z.array(z.any()),
      }),
    )
    .min(1)
    .max(50),
});
