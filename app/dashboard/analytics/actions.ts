"use server";

import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { auth } from "@/lib/auth";

export async function generateKnowledgeRecommendations() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/sign-in");
  }

  // Get the owner's business
  const [currentBusiness] = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (!currentBusiness) {
    return {
      success: false,
      error: "Business not found.",
    };
  }

  // Get unanswered assistant responses
  const unansweredMessages = await db
    .select({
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
    .limit(100);

  if (unansweredMessages.length === 0) {
    return {
      success: false,
      error: "No unanswered customer questions found.",
    };
  }

  // Retrieve the original customer questions
  const questions = await Promise.all(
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

      return question?.content;
    }),
  );

  const validQuestions = questions.filter((question): question is string =>
    Boolean(question),
  );

  if (validQuestions.length === 0) {
    return {
      success: false,
      error: "Could not retrieve the original customer questions.",
    };
  }

  // Generate recommendations
  const { text } = await generateText({
    model: google("gemini-2.5-flash"),

    prompt: `
You are Kaabe, a business knowledge-base improvement assistant.

BUSINESS:
${currentBusiness.name}

DESCRIPTION:
${currentBusiness.description ?? "Not provided"}

UNANSWERED CUSTOMER QUESTIONS:
${validQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

TASK:
Analyze these unanswered customer questions and recommend what information
the business should add to its knowledge base.

RULES:
- Identify the information customers are looking for.
- Recommend specific topics or details the business should document.
- Group similar questions into one recommendation.
- Prioritize repeated questions.
- Never invent answers or business facts.
- Do not claim that information is missing unless the questions indicate it.
- Keep recommendations practical and concise.
- Return a numbered list.
- Respond in English.
`,
  });

  return {
    success: true,
    recommendations: text,
  };
}
