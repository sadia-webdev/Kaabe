import { count, desc, eq } from "drizzle-orm";
import { MessagesSquare, UserRound, Users } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { db } from "@/db/drizzle";
import { business, conversation } from "@/db/schema";
import { auth } from "@/lib/auth";

export default async function ConversationsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/sign-in");
  }

  // Get the owner's business
  const [currentBusiness] = await db
    .select({
      id: business.id,
      name: business.name,
    })
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (!currentBusiness) {
    redirect("/dashboard/business");
  }

  // Count all conversations belonging to this business
  const [conversationCount] = await db
    .select({ count: count() })
    .from(conversation)
    .where(eq(conversation.businessId, currentBusiness.id));

  // Get recent customer conversations
  const conversations = await db
    .select()
    .from(conversation)
    .where(eq(conversation.businessId, currentBusiness.id))
    .orderBy(desc(conversation.createdAt))
    .limit(50);

  return (
    <main className='min-h-screen space-y-8 bg-neutral-50/50 p-6 md:p-10'>
      {/* Header */}
      <div>
        <h1 className='text-2xl font-bold tracking-tight text-neutral-900'>
          Customer Conversations
        </h1>
        <p className='mt-1 text-sm text-neutral-500'>
          View and manage conversations with your AI assistant for{" "}
          <span className='font-medium text-neutral-800'>
            {currentBusiness.name}
          </span>
          .
        </p>
      </div>

      {/* Summary */}
      <div className='grid gap-5 sm:grid-cols-2'>
        <div className='rounded-2xl border border-neutral-200 bg-white p-6'>
          <div className='flex items-center justify-between'>
            <span className='text-sm font-medium text-neutral-500'>
              Total Conversations
            </span>
            <MessagesSquare className='h-5 w-5 text-blue-600' />
          </div>
          <p className='mt-4 text-3xl font-bold text-neutral-900'>
            {conversationCount.count}
          </p>
        </div>

        <div className='rounded-2xl border border-neutral-200 bg-white p-6'>
          <div className='flex items-center justify-between'>
            <span className='text-sm font-medium text-neutral-500'>
              Recent Conversations
            </span>
            <Users className='h-5 w-5 text-purple-600' />
          </div>
          <p className='mt-4 text-3xl font-bold text-neutral-900'>
            {conversations.length}
          </p>
          <p className='mt-1 text-xs text-neutral-400'>
            Latest 50 conversations
          </p>
        </div>
      </div>

      {/* Conversation List */}
      <section className='rounded-2xl border border-neutral-200 bg-white p-6'>
        <div className='mb-5'>
          <h2 className='text-lg font-bold text-neutral-900'>
            All Conversations
          </h2>
          <p className='text-sm text-neutral-500'>
            Recent interactions with your business AI assistant.
          </p>
        </div>

        {conversations.length === 0 ? (
          <div className='py-16 text-center'>
            <MessagesSquare className='mx-auto h-10 w-10 text-neutral-300' />
            <p className='mt-3 font-semibold text-neutral-700'>
              No conversations yet
            </p>
            <p className='mt-1 text-sm text-neutral-400'>
              Customer conversations will appear here when someone uses your
              public AI assistant.
            </p>
          </div>
        ) : (
          <div className='divide-y divide-neutral-100'>
            {conversations.map((chat) => (
              <Link
                key={chat.id}
                href={`/dashboard/conversations/${chat.id}`}
                className='flex items-center justify-between gap-4 rounded-xl px-3 py-4 transition hover:bg-neutral-50'
              >
                <div className='flex min-w-0 items-center gap-3'>
                  <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600'>
                    <UserRound className='h-5 w-5' />
                  </div>

                  <div className='min-w-0'>
                    <p className='truncate text-sm font-semibold text-neutral-800'>
                      {chat.userId
                        ? "Registered customer"
                        : "Anonymous customer"}
                    </p>
                    <p className='mt-1 truncate text-xs text-neutral-500'>
                      {chat.title || "Untitled conversation"}
                    </p>
                  </div>
                </div>

                <div className='shrink-0 text-right'>
                  <p className='text-xs text-neutral-500'>
                    {chat.createdAt.toLocaleDateString()}
                  </p>
                  <p className='mt-1 text-xs font-medium text-blue-600'>
                    View conversation →
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
