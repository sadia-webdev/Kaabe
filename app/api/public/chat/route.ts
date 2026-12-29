import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { searchDocuments } from "@/lib/search";
import { convertToModelMessages, streamText, UIMessage } from "ai";
import { google } from "@ai-sdk/google";
import { and, eq } from "drizzle-orm";
import { publicChatRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0]?.trim() || "unknown";

  const { success, limit, remaining, reset } =
    await publicChatRateLimit.limit(ip);

  if (!success) {
    return Response.json(
      {
        error: "Too many requests. Please try again later.",
      },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": limit.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": reset.toString(),
          "Retry-After": Math.max(
            1,
            Math.ceil((reset - Date.now()) / 1000),
          ).toString(),
        },
      },
    );
  }

  const {
    messages,
    slug,
    conversationId,
  }: {
    messages: UIMessage[];
    slug: string;
    conversationId?: string;
  } = await request.json();

  const latestMessage = messages[messages.length - 1];

  const textPart = latestMessage?.parts.find((part) => part.type === "text");

  if (!textPart || latestMessage.role !== "user") {
    return new Response("Invalid user message", { status: 400 });
  }

  if (!slug || !textPart.text) {
    return new Response("Slug and message are required", {
      status: 400,
    });
  }

  // 1. Find the business using its public slug
  const businessResult = await db
    .select()
    .from(business)
    .where(and(eq(business.slug, slug), eq(business.isPublished, true)))
    .limit(1);

  if (businessResult.length === 0) {
    return new Response("Business not found", {
      status: 404,
    });
  }

  const currentBusiness = businessResult[0];

  // 2. Find existing conversation
  let currentConversation;

  if (conversationId) {
    const conversationResult = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (conversationResult.length > 0) {
      currentConversation = conversationResult[0];

      // Make sure this conversation belongs to this business
      if (currentConversation.businessId !== currentBusiness.id) {
        return new Response("Forbidden", {
          status: 403,
        });
      }
    }
  }

  // 3. Create anonymous conversation if needed
  if (!currentConversation) {
    const newConversation = await db
      .insert(conversation)
      .values({
        id: conversationId ?? crypto.randomUUID(),
        title: textPart.text.slice(0, 50),
        userId: null,
        businessId: currentBusiness.id,
      })
      .returning();

    currentConversation = newConversation[0];
  }

  await db.insert(message).values({
    id: crypto.randomUUID(),
    content: textPart.text,
    role: "user",
    conversationId: currentConversation.id,
    userId: null,
  });

  const results = await searchDocuments(textPart.text, currentBusiness.id);

  const context = results
    .map((result) => result.metadata?.text)
    .filter(Boolean)
    .join("\n\n");

  const modelMessages = await convertToModelMessages(messages);

  const result = await streamText({
    model: google("gemini-2.5-flash"),

    system: `You are Kaabe, the AI assistant for ${currentBusiness.name}.
Your job is to help customers using the business information provided below.



BUSINESS INFORMATION:
Name: ${currentBusiness.name}
Description: ${currentBusiness.description ?? "Not provided"}

KNOWLEDGE BASE:
${context || "No relevant business information was found."}



ANSWERING RULES:
1. Answer using only the supplied business information.
2. Never invent prices, services, contact details, policies, or other business facts.
3. Use previous conversation messages to understand follow-up questions.
4. If the information is insufficient to answer a question, clearly say:

"I don't have enough information to answer that question accurately. Please contact the business directly for assistance."

5. Do not guess or provide potentially misleading answers.
6. Keep answers friendly, clear, and concise.
7. Respond in the language used by the customer.

IMPORTANT:
When you cannot answer a question from the available business information, your response MUST begin with the exact sentence specified in rule 4.`,

    messages: modelMessages,
  });

  const responseText = await result.text;

  const normalizedResponse = responseText.trim().toLowerCase();

  const isUnanswered =
    normalizedResponse.startsWith("i don't have that information") ||
    normalizedResponse.startsWith(
      "i don't have enough information to answer that question accurately",
    );

  await db.insert(message).values({
    id: crypto.randomUUID(),
    content: responseText,
    role: "assistant",
    isUnanswered,
    conversationId: currentConversation.id,
    userId: null,
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "X-RateLimit-Limit": limit.toString(),
      "X-RateLimit-Remaining": remaining.toString(),
      "X-RateLimit-Reset": reset.toString(),
    },
  });
}
