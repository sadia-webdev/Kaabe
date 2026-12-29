import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { auth } from "@/lib/auth";

export default async function CustomerConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;

  // 1. Authenticate the owner
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/sign-in");
  }

  // 2. Find the owner's business
  const [currentBusiness] = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (!currentBusiness) {
    redirect("/dashboard/business");
  }

  // 3. Verify this conversation belongs to the owner's business
  const [currentConversation] = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.id, conversationId),
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
      ),
    )
    .limit(1);

  if (!currentConversation) {
    notFound();
  }

  // 4. Fetch the conversation messages
  const messages = await db
    .select()
    .from(message)
    .where(eq(message.conversationId, conversationId))
    .orderBy(asc(message.createdAt));

  const customerType = currentConversation.userId
    ? "Registered customer"
    : "Anonymous customer";

  return (
    <div className='mx-auto max-w-4xl space-y-6'>
      {/* Header */}
      <div className='space-y-3'>
        <Link
          href='/dashboard/conversations'
          className='text-sm text-muted-foreground hover:text-foreground'
        >
          ← Back to conversations
        </Link>

        <div>
          <h1 className='text-2xl font-semibold text-foreground'>
            {currentConversation.title}
          </h1>

          <p className='mt-1 text-sm text-muted-foreground'>
            {customerType} · {currentConversation.createdAt.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className='space-y-4'>
        {messages.length === 0 ? (
          <div className='rounded-xl border border-border p-8 text-center text-muted-foreground'>
            No messages in this conversation yet.
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    isUser
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-card-foreground"
                  }`}
                >
                  <p className='mb-1 text-xs font-medium opacity-70'>
                    {isUser ? "Customer" : "Kaabe AI"}
                  </p>

                  <p className='whitespace-pre-wrap wrap-break-word text-sm'>
                    {msg.content}
                  </p>

                  <p className='mt-2 text-right text-xs opacity-60'>
                    {msg.createdAt.toLocaleString()}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
