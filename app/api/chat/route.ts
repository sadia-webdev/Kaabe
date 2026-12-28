import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { auth } from "@/lib/auth";
import { searchDocuments } from "@/lib/search";
import { google } from "@ai-sdk/google";
import { convertToModelMessages, streamText, UIMessage } from "ai";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { headers } from "next/headers";

const maxDuration = 30;

export async function POST(request: Request) {
  const {
    messages,
    conversationId,
  }: {
    messages: UIMessage[];
    conversationId?: string;
  } = await request.json();

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const businessResult = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (businessResult.length === 0) {
    return new Response("Business not found", { status: 404 });
  }

  const currentBusiness = businessResult[0];

  const customerConversations = await db
    .select({
      conversationId: conversation.id,
      title: conversation.title,
      content: message.content,
      role: message.role,
      createdAt: message.createdAt,
    })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
      ),
    )
    .orderBy(desc(message.createdAt))
    .limit(100);

    console.log("CURRENT BUSINESS ID:", currentBusiness.id);

  const unansweredMessages = await db
    .select({
      question: message.content,
      conversationId: conversation.id,
      createdAt: message.createdAt,
    })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
        eq(message.role, "assistant"),
        eq(message.isUnanswered, true),
      ),
    )
    .orderBy(desc(message.createdAt))
    .limit(50);


    

  console.log("UNANSWERED MESSAGES:", unansweredMessages);
  console.log("UNANSWERED COUNT:", unansweredMessages.length);

  const unansweredQuestions = await Promise.all(
    unansweredMessages.map(async (item) => {
      const [question] = await db
        .select({
          content: message.content,
        })
        .from(message)
        .where(
          and(
            eq(message.conversationId, item.conversationId),
            eq(message.role, "user"),
            lt(message.createdAt, item.createdAt),
          ),
        )
        .orderBy(desc(message.createdAt))
        .limit(1);

      return {
        question: question?.content ?? "Original question unavailable",
        createdAt: item.createdAt,
      };
    }),
  );

  const unansweredContext = unansweredQuestions
    .map((item) => `Customer question: ${item.question}`)
    .join("\n\n");

  const customerContext = customerConversations
    .reverse()
    .map((item) => `Conversation: ${item.title}\n${item.role}: ${item.content}`)
    .join("\n\n");

  console.log("UNANSWERED CONTEXT:", unansweredContext);
  const latestMessage = messages[messages.length - 1];

  const textPart = latestMessage?.parts.find((part) => part.type === "text");

  if (!textPart || latestMessage.role !== "user") {
    return new Response("Invalid user message", { status: 400 });
  }

  let currentConversation;

  if (conversationId) {
    const conversationResult = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (conversationResult.length > 0) {
      currentConversation = conversationResult[0];

      // Conversation exists, but belongs to another user
      if (
        currentConversation.userId !== session.user.id ||
        currentConversation.businessId !== currentBusiness.id
      ) {
        return new Response("Forbidden", { status: 403 });
      }
    } else {
      // Conversation does not exist → create it
      const title = textPart.text.slice(0, 50);

      const newConversation = await db
        .insert(conversation)
        .values({
          id: conversationId,
          title,
          userId: session.user.id,
          businessId: currentBusiness.id,
        })
        .returning();

      currentConversation = newConversation[0];
    }
  }

  if (!currentConversation) {
    return new Response("Conversation not found", { status: 404 });
  }

  // Save the user's message
  await db.insert(message).values({
    id: crypto.randomUUID(),
    content: textPart.text,
    role: latestMessage.role,
    conversationId: currentConversation.id,
    userId: session.user.id,
  });

  const results = await searchDocuments(textPart.text, currentBusiness.id);

  const context = results
    .map((result) => result.metadata?.text)
    .filter(Boolean)
    .join("\n\n");

  const modelMessages = await convertToModelMessages(messages);

  const result = await streamText({
    model: google("gemini-2.5-flash"),

    system: `You are Kaabe, an AI business intelligence assistant.

You help business owners understand their customers, conversations, and business knowledge.

BUSINESS INFORMATION:
Name: ${currentBusiness.name}
Description: ${currentBusiness.description ?? "Not provided"}

KNOWLEDGE BASE:
${context || "No relevant knowledge base information was found."}

CUSTOMER CONVERSATIONS:
${customerContext || "No customer conversations are available yet."}


UNANSWERED CUSTOMER QUESTIONS:
${unansweredContext || "No unanswered customer questions have been recorded."}

YOUR RESPONSIBILITIES:
1. Identify frequently asked customer questions.
2. Explain common customer interests and needs.
3. Identify questions the business AI could not answer.
4. Suggest improvements to the business knowledge base.
5. Summarize customer activity and conversation trends.
6. Help the owner make better business decisions based on available evidence.
7. When asked about unanswered questions, use the UNANSWERED CUSTOMER QUESTIONS data.
8. Identify repeated unanswered questions and suggest what information the owner should add to the knowledge base.
9. Never claim a question is unanswered unless it appears in the supplied unanswered-question data.
10. Distinguish between individual questions and repeated questions.


IMPORTANT RULES:
- Base your answers on the supplied business and customer data.
- Never invent statistics, customer feedback, or business facts.
- Distinguish between confirmed facts and your own suggestions.
- When discussing customer trends, remember that the supplied conversations are a limited sample, not necessarily the complete history.
- If asked for exact counts, only provide counts you can reliably establish.
- If there is insufficient information, say so clearly.
- Never pretend to have access to data that was not provided.
- Be concise, practical, and helpful.
- Respond in the language used by the business owner.`,

    messages: modelMessages,
  });

  const responseText = await result.text;

  await db.insert(message).values({
    id: crypto.randomUUID(),
    content: responseText,
    role: "assistant",
    conversationId: currentConversation.id,
    userId: session.user.id,
  });

  return result.toUIMessageStreamResponse();
}
