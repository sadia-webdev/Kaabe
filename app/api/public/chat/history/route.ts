import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const slug = searchParams.get("slug");
  const conversationId = searchParams.get("conversationId");

  if (!slug || !conversationId) {
    return Response.json(
      { error: "Slug and conversation ID are required" },
      { status: 400 },
    );
  }

  const [currentBusiness] = await db
    .select({ id: business.id })
    .from(business)
    .where(and(eq(business.slug, slug), eq(business.isPublished, true)))
    .limit(1);

  if (!currentBusiness) {
    return Response.json({ error: "Business not found" }, { status: 404 });
  }

  const [currentConversation] = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      and(
        eq(conversation.id, conversationId),
        eq(conversation.businessId, currentBusiness.id),
      ),
    )
    .limit(1);

  if (!currentConversation) {
    return Response.json([]);
  }

  const messages = await db
    .select()
    .from(message)
    .where(eq(message.conversationId, conversationId))
    .orderBy(asc(message.createdAt));

  const history = messages
    .filter((msg) => msg.role === "user" || msg.role === "assistant")
    .map((msg) => ({
      id: msg.id,
      role: msg.role as "user" | "assistant",
      parts: [{ type: "text" as const, text: msg.content }],
    }));

  return Response.json(history);
}
