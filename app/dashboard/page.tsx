import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import {
  ArrowUpRight,
  Bot,
  FileText,
  MessageSquare,
  MessagesSquare,
  Plus,
  SquarePen,
} from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { MessageTrendChart } from "@/components/message-trend-chart";
import { db } from "@/db/drizzle";
import { business, conversation, document, message } from "@/db/schema";
import { auth } from "@/lib/auth";
import { PublicChatCard } from "@/components/public-chat-card";

export default async function DashboardPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

  const userBusiness = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (userBusiness.length === 0) {
    redirect("/dashboard/business");
  }

  const currentBusiness = userBusiness[0];

  const conversationCount = await db
    .select({ count: count() })
    .from(conversation)
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
      ),
    );

  const messageCount = await db
    .select({ count: count() })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
      ),
    );

  const documentCount = await db
    .select({ count: count() })
    .from(document)
    .where(eq(document.businessId, currentBusiness.id));

  const recentDocuments = await db
    .select()
    .from(document)
    .where(eq(document.businessId, currentBusiness.id))
    .orderBy(desc(document.createdAt))
    .limit(5);

  const recentConversations = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
      ),
    )
    .orderBy(desc(conversation.updatedAt))
    .limit(5);
  const DAYS = 14; // swap to 7 or 30 whenever you want

  const since = new Date();
  since.setDate(since.getDate() - (DAYS - 1));
  since.setHours(0, 0, 0, 0);

  const rawTrend = await db
    .select({
      day: sql<string>`date_trunc('day', ${message.createdAt})::date`.as("day"),
      count: count(),
    })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        eq(message.role, "user"),
        gte(message.createdAt, since),
      ),
    )
    .groupBy(sql`date_trunc('day', ${message.createdAt})`)
    .orderBy(sql`date_trunc('day', ${message.createdAt})`);

  const trendMap = new Map(
    rawTrend.map((row) => [new Date(row.day).toDateString(), row.count]),
  );

  const messageTrend = Array.from({ length: DAYS }, (_, i) => {
    const date = new Date(since);
    date.setDate(date.getDate() + i);
    return {
      date: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      count: trendMap.get(date.toDateString()) ?? 0,
    };
  });

  return (
    <main className='min-h-screen space-y-8 bg-background p-6 md:p-10'>
      {/* Top Banner / Hero Header */}

      {/* Welcome Header */}
      <div className='flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <div className='flex items-center gap-2'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-emerald-500/10' />
            <span className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
              RAG Engine Active
            </span>
          </div>

          <h1 className='mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl'>
            Welcome back, {session.user?.name || "User"}
          </h1>

          <p className='mt-1 text-sm text-muted-foreground'>
            Managing{" "}
            <span className='font-medium text-foreground'>
              {currentBusiness.name}
            </span>{" "}
            AI assistant & knowledge pipeline.
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-3'>
          <Link
            href='/dashboard/knowledge'
            className='inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted'
          >
            <Plus className='h-4 w-4' />
            Add Knowledge
          </Link>

          <Link
            href='/dashboard/chat'
            className='inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90'
          >
            <SquarePen className='h-4 w-4' />
            Chat
          </Link>
        </div>
      </div>

      {/* Primary Analytics Stats */}
      <div className='grid gap-5 md:grid-cols-3'>
        {/* Card 1 */}
        <div className='relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-xs transition hover:shadow-md'>
          <div className='flex items-center justify-between'>
            <span className='text-sm font-medium text-muted-foreground'>
              Total Conversations
            </span>
            <div className='rounded-lg bg-primary/10 p-2.5 text-primary'>
              <MessagesSquare className='h-5 w-5' />
            </div>
          </div>
          <div className='mt-4 flex items-baseline gap-2'>
            <p className='text-3xl font-bold tracking-tight text-foreground'>
              {conversationCount[0].count}
            </p>
            <span className='text-xs font-medium text-emerald-600'>Active</span>
          </div>
        </div>

        {/* Card 2 */}
        <div className='relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-xs transition hover:shadow-md'>
          <div className='flex items-center justify-between'>
            <span className='text-sm font-medium text-muted-foreground'>
              Messages
            </span>
            <div className='rounded-lg bg-primary/10 p-2.5 text-primary'>
              <MessageSquare className='h-5 w-5' />
            </div>
          </div>
          <div className='mt-4 flex items-baseline gap-2'>
            <p className='text-3xl font-bold tracking-tight text-foreground'>
              {messageCount[0].count}
            </p>
            <span className='text-xs font-medium text-muted-foreground'>
              Total queries
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className='relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-xs transition hover:shadow-md'>
          <div className='flex items-center justify-between'>
            <span className='text-sm font-medium text-muted-foreground'>
              Knowledge Documents
            </span>
            <div className='rounded-lg bg-primary/10 p-2.5 text-primary'>
              <FileText className='h-5 w-5' />
            </div>
          </div>
          <div className='mt-4 flex items-baseline gap-2'>
            <p className='text-3xl font-bold tracking-tight text-foreground'>
              {documentCount[0].count}
            </p>
            <span className='text-xs font-medium text-emerald-600'>
              Indexed
            </span>
          </div>
        </div>
      </div>

      <PublicChatCard
        businessId={currentBusiness.id}
        slug={currentBusiness.slug}
        isPublished={currentBusiness.isPublished}
      />

      <section className='space-y-4'>
        <div>
          <h2 className='text-lg text-foreground  font-semibold'>
            Message activity
          </h2>
          <p className='text-sm text-muted-foreground'>Last {DAYS} days</p>
        </div>
        <div className='rounded-2xl border border-border bg-card p-6'>
          <MessageTrendChart data={messageTrend} />
        </div>
      </section>

      {/* 2-Column Content Grid */}
      <div className='grid gap-8 lg:grid-cols-2'>
        {/* Knowledge Base Section */}
        <section className='flex flex-col rounded-2xl border border-border bg-card p-6 shadow-xs'>
          <div className='flex items-center justify-between pb-4'>
            <div>
              <h2 className='text-lg font-bold text-foreground'>
                Knowledge Base
              </h2>
              <p className='text-xs text-muted-foreground'>
                Documents training your AI context
              </p>
            </div>
            <Link
              href='/dashboard/knowledge'
              className='text-xs font-semibold text-muted-foreground hover:text-primary hover:underline'
            >
              View all
            </Link>
          </div>

          <div className='mt-2 divide-y divide-border'>
            {recentDocuments.length === 0 ? (
              <div className='py-12 text-center'>
                <FileText className='mx-auto h-8 w-8 text-muted-foreground' />
                <p className='mt-2 text-sm font-medium text-muted-foreground'>
                  No documents indexed
                </p>
                <p className='text-xs text-muted-foreground'>
                  Upload PDF, TXT or DOCX to train your assistant.
                </p>
              </div>
            ) : (
              recentDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className='flex items-center justify-between py-3.5 transition'
                >
                  <div className='flex items-center gap-3'>
                    <div className='flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground'>
                      <FileText className='h-5 w-5' />
                    </div>
                    <div>
                      <p className='text-sm font-semibold text-foreground line-clamp-1'>
                        {doc.name}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {doc.fileType || "Knowledge Doc"}
                      </p>
                    </div>
                  </div>
                  <span className='inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400'>
                    <span className='h-1.5 w-1.5 rounded-full bg-emerald-500/10' />
                    Indexed
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Conversations Section */}
        <section className='flex flex-col rounded-2xl border border-border bg-card p-6 shadow-xs'>
          <div className='flex items-center justify-between pb-4'>
            <div>
              <h2 className='text-lg font-bold text-foreground'>
                Recent Chats
              </h2>
              <p className='text-xs text-muted-foreground'>
                Live interactions with your AI agent
              </p>
            </div>
            <Link
              href='/dashboard/conversations'
              className='text-xs font-semibold text-muted-foreground hover:text-primary hover:underline'
            >
              View all
            </Link>
          </div>

          <div className='mt-2 divide-y divide-border'>
            {recentConversations.length === 0 ? (
              <div className='py-12 text-center'>
                <MessagesSquare className='mx-auto h-8 w-8 text-muted-foreground' />
                <p className='mt-2 text-sm font-medium text-muted-foreground'>
                  No conversations yet
                </p>
                <p className='text-xs text-muted-foreground'>
                  Your chatbot interactions will appear here.
                </p>
              </div>
            ) : (
              recentConversations.map((chat) => (
                <Link
                  key={chat.id}
                  href={`/dashboard/conversations/${chat.id}`}
                  className='group flex items-center justify-between py-3.5 transition hover:bg-muted/80 rounded-xl px-2 -mx-2'
                >
                  <div className='flex items-center gap-3'>
                    <div>
                      <p className='text-sm font-semibold text-foreground group-hover:text-primary line-clamp-1'>
                        {chat.title || "Untitled Conversation"}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        RAG Chat Query
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className='h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary' />
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
