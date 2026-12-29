import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { publicChatRateLimit } from "@/lib/rate-limit";
import { searchDocuments } from "@/lib/search";
import { publicChatSchema } from "@/lib/validations/public-chat";
import { google } from "@ai-sdk/google";
import { convertToModelMessages, streamText } from "ai";
import { and, eq } from "drizzle-orm";

export async function POST(request: Request) {
  try {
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

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON request." }, { status: 400 });
    }

    const parsed = publicChatSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json({ error: "Invalid chat request." }, { status: 400 });
    }

    const { messages, slug, conversationId } = parsed.data;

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

    try {
      await db.insert(message).values({
        id: crypto.randomUUID(),
        content: textPart.text,
        role: "user",
        conversationId: currentConversation.id,
        userId: null,
      });
    } catch (error) {
      console.error("[Kaabe] Failed to save customer message:", error);

      return Response.json(
        { error: "We couldn't process your message. Please try again." },
        { status: 503 },
      );
    }

    let results;

    try {
      results = await searchDocuments(textPart.text, currentBusiness.id);
    } catch (error) {
      console.error("Pinecone search failed:", error);
      return Response.json(
        {
          error:
            "Our knowledge base is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 },
      );
    }

    const context = results
      .map((result) => result.metadata?.text)
      .filter(Boolean)
      .join("\n\n");

    const modelMessages = await convertToModelMessages(messages);

    const result = streamText({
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
4. If information is insufficient, say:
"I don't have enough information to answer that question accurately. Please contact the business directly for assistance."
5. Do not guess or provide misleading answers.
6. Keep answers friendly, clear, and concise.
7. Respond in the customer's language.

IMPORTANT:
When you cannot answer using the available information, your response MUST begin with the exact sentence specified in rule 4.`,

      messages: modelMessages,

      abortSignal: AbortSignal.timeout(30_000),

      onEnd: async ({ text, finishReason }) => {
        if (finishReason === "error") {
          console.error("[Kaabe] AI generation incomplete:", finishReason);
          return;
        }

        const normalizedResponse = text.trim().toLowerCase();

        const isUnanswered =
          normalizedResponse.startsWith("i don't have that information") ||
          normalizedResponse.startsWith(
            "i don't have enough information to answer that question accurately",
          );

        try {
          await db.insert(message).values({
            id: crypto.randomUUID(),
            content: text,
            role: "assistant",
            isUnanswered,
            conversationId: currentConversation.id,
            userId: null,
          });
        } catch (error) {
          console.error("[Kaabe] Failed to save assistant response:", error);
        }
      },

      onAbort: ({ steps }) => {
        console.error("[Kaabe] AI generation aborted. Steps:", steps.length);
      },
    });

    return result.toUIMessageStreamResponse({
      headers: {
        "X-RateLimit-Limit": limit.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": reset.toString(),
      },

      onError: (error) => {
        console.error("[Kaabe] Gemini streaming error:", error);

        return "Our AI assistant is temporarily unavailable. Please try again shortly.";
      },
    });
  } catch (error) {
    console.error("[Kaabe] Unexpected public chat API error:", error);

    return Response.json(
      {
        error: "Something went wrong. Please try again shortly.",
      },
      { status: 500 },
    );
  }
}
