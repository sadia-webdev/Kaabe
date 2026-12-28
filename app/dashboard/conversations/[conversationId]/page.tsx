import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";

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
          className='text-sm text-gray-500 hover:text-gray-900'
        >
          ← Back to conversations
        </Link>

        <div>
          <h1 className='text-2xl font-semibold text-gray-900'>
            {currentConversation.title}
          </h1>

          <p className='mt-1 text-sm text-gray-500'>
            {customerType} · {currentConversation.createdAt.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className='space-y-4'>
        {messages.length === 0 ? (
          <div className='rounded-xl border border-gray-200 p-8 text-center text-gray-500'>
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
                      ? "bg-violet-600 text-white"
                      : "border border-gray-200 bg-gray-50 text-gray-800"
                  }`}
                >
                  <p className='mb-1 text-xs font-medium opacity-70'>
                    {isUser ? "Customer" : "Kaabe AI"}
                  </p>

                  <p className='whitespace-pre-wrap break-words text-sm'>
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
