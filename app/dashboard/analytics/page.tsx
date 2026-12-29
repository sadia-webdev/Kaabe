import { and, count, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { db } from "@/db/drizzle";
import { business, conversation, message } from "@/db/schema";
import { auth } from "@/lib/auth";
import { KnowledgeRecommendations } from "@/components/knowledge-recommendations";

const DAYS = 14;

const page = async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/sign-in");
  }

  const businessResult = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (businessResult.length === 0) {
    redirect("/dashboard/business");
  }

  const currentBusiness = businessResult[0];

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

  const averageMessages =
    conversationCount[0].count > 0
      ? (
          Number(messageCount[0].count) / Number(conversationCount[0].count)
        ).toFixed(1)
      : "0";

  const customerQuestions = await db
    .select({ count: count() })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
        eq(message.role, "user"),
      ),
    );

  // Total unanswered questions
  const unansweredCount = await db
    .select({ count: count() })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
        eq(message.role, "assistant"),
        eq(message.isUnanswered, true),
      ),
    );

  // Latest unanswered assistant responses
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

  // Find the original customer question for each response
  const recentUnansweredQuestions = await Promise.all(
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

  // Group repeated unanswered questions
  const questionGroups = new Map<
    string,
    {
      question: string;
      count: number;
    }
  >();

  for (const item of recentUnansweredQuestions) {
    const normalizedQuestion = item.question
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

    if (
      !normalizedQuestion ||
      normalizedQuestion === "original question unavailable"
    ) {
      continue;
    }

    const existing = questionGroups.get(normalizedQuestion);

    if (existing) {
      existing.count += 1;
    } else {
      questionGroups.set(normalizedQuestion, {
        question: item.question.trim(),
        count: 1,
      });
    }
  }

  const frequentlyUnansweredQuestions = Array.from(questionGroups.values())
    .filter((item) => item.count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const since = new Date();

  since.setDate(since.getDate() - (DAYS - 1));
  since.setHours(0, 0, 0, 0);

  const rawActivity = await db
    .select({
      day: sql<string>`
        date_trunc('day', ${message.createdAt})::date
      `.as("day"),
      count: count(),
    })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.businessId, currentBusiness.id),
        isNull(conversation.userId),
        eq(message.role, "user"),
        gte(message.createdAt, since),
      ),
    )
    .groupBy(sql`date_trunc('day', ${message.createdAt})`)
    .orderBy(sql`date_trunc('day', ${message.createdAt})`);

  const activityMap = new Map(
    rawActivity.map((row) => [
      new Date(row.day).toDateString(),
      Number(row.count),
    ]),
  );

  const customerActivity = Array.from({ length: DAYS }, (_, i) => {
    const date = new Date(since);

    date.setDate(date.getDate() + i);

    return {
      date: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      count: activityMap.get(date.toDateString()) ?? 0,
    };
  });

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
    .limit(8);

  const maxActivity = Math.max(...customerActivity.map((day) => day.count), 1);

  return (
    <div className='min-h-screen bg-background p-8 text-foreground'>
      <div className='mx-auto max-w-7xl space-y-8'>
        {/* HEADER */}

        <div>
          <p className='text-sm font-medium text-primary'>Analytics</p>

          <h1 className='mt-1 text-3xl font-bold'>Customer insights</h1>

          <p className='mt-2 text-muted-foreground'>
            Understand what customers are asking and how they interact with your
            AI assistant.
          </p>
        </div>

        {/* STAT CARDS */}

        <div className='grid gap-4 md:grid-cols-2 lg:grid-cols5'>
          <div className='rounded-xl border border-border bg-card p-5'>
            <p className='text-sm text-muted-foreground'>Conversations</p>

            <p className='mt-2 text-3xl font-bold'>
              {conversationCount[0].count}
            </p>

            <p className='mt-1 text-xs text-muted-foreground'>
              Total conversations
            </p>
          </div>

          <div className='rounded-xl border border-border bg-card p-5'>
            <p className='text-sm text-muted-foreground'>Customer questions</p>

            <p className='mt-2 text-3xl font-bold'>
              {customerQuestions[0].count}
            </p>

            <p className='mt-1 text-xs text-muted-foreground'>
              Questions asked by customers
            </p>
          </div>

          <div className='rounded-xl border border-border bg-card p-5'>
            <p className='text-sm text-muted-foreground'>
              Unanswered questions
            </p>

            <p className='mt-2 text-3xl font-bold text-red-600'>
              {unansweredCount[0].count}
            </p>

            <p className='mt-1 text-xs text-muted-foreground'>
              Questions your AI couldn not answer
            </p>
          </div>

          <div className='rounded-xl border border-border bg-card p-5'>
            <p className='text-sm text-muted-foreground'>Total messages</p>

            <p className='mt-2 text-3xl font-bold'>{messageCount[0].count}</p>

            <p className='mt-1 text-xs text-muted-foreground'>
              Customer + AI messages
            </p>
          </div>

          <div className='rounded-xl border border-border bg-card p-5'>
            <p className='text-sm text-muted-foreground'>Avg. messages</p>

            <p className='mt-2 text-3xl font-bold'>{averageMessages}</p>

            <p className='mt-1 text-xs text-muted-foreground'>
              Messages per conversation
            </p>
          </div>
        </div>

        {/* CUSTOMER ACTIVITY */}

        <div className='rounded-xl border border-border bg-card p-6'>
          <div className='mb-6'>
            <h2 className='text-lg font-semibold'>Customer activity</h2>

            <p className='text-sm text-muted-foreground'>
              Customer questions over the last 14 days
            </p>
          </div>

          <div className='flex h-64 items-end gap-2'>
            {customerActivity.map((day) => (
              <div
                key={day.date}
                className='flex h-full flex-1 flex-col items-center justify-end gap-2'
              >
                <div className='text-xs text-muted-foreground'>
                  {day.count > 0 ? day.count : ""}
                </div>

                <div
                  className='w-full rounded-t-md bg-primary/80 transition-all'
                  style={{
                    height:
                      day.count === 0
                        ? "4px"
                        : `${Math.max((day.count / maxActivity) * 85, 8)}%`,
                  }}
                />

                <span className='text-[10px] text-muted-foreground'>
                  {day.date}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* UNANSWERED QUESTIONS */}
        <div className='rounded-xl border border-border bg-card p-6'>
          <div className='mb-5'>
            <h2 className='text-lg font-semibold'>
              Unanswered customer questions
            </h2>

            <p className='text-sm text-muted-foreground'>
              Questions your AI assistant couldn not answer
            </p>
          </div>

          <div className='space-y-3'>
            {recentUnansweredQuestions.length === 0 ? (
              <p className='py-8 text-center text-sm text-muted-foreground'>
                Great! No unanswered questions recorded.
              </p>
            ) : (
              recentUnansweredQuestions.map((item, index) => (
                <div
                  key={`${item.createdAt.toISOString()}-${index}`}
                  className='rounded-lg border border-border bg-background p-4'
                >
                  <p className='font-medium'>{item.question}</p>

                  <p className='mt-2 text-xs text-muted-foreground'>
                    {item.createdAt.toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* FREQUENTLY UNANSWERED QUESTIONS */}

        <div className='rounded-xl border border-border bg-card p-6'>
          <div className='mb-5'>
            <h2 className='text-lg font-semibold'>
              Frequently unanswered questions
            </h2>

            <p className='text-sm text-muted-foreground'>
              Repeated questions that may indicate missing knowledge
            </p>
          </div>

          <div className='space-y-3'>
            {frequentlyUnansweredQuestions.length === 0 ? (
              <p className='py-8 text-center text-sm text-muted-foreground'>
                No repeated unanswered questions yet.
              </p>
            ) : (
              frequentlyUnansweredQuestions.map((item, index) => (
                <div
                  key={index}
                  className='flex items-center justify-between gap-4 rounded-lg border border-border bg-background p-4'
                >
                  <p className='font-medium'>{item.question}</p>

                  <span className='shrink-0 rounded-full bg-red-500/10 px-3 py-1 text-sm font-semibold text-red-600 dark:text-red-400'>
                    {item.count} times
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <KnowledgeRecommendations />

        {/* LOWER SECTION */}

        {/* RECENT CONVERSATIONS */}
        <div className='grid gap-6 lg:grid-cols-2'>
          <div className='rounded-xl border border-border bg-card p-6'>
            <div className='mb-5'>
              <h2 className='text-lg font-semibold'>Recent conversations</h2>

              <p className='text-sm text-muted-foreground'>
                Latest customer activity
              </p>
            </div>

            <div className='space-y-3'>
              {recentConversations.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                  No conversations yet.
                </p>
              ) : (
                recentConversations.map((chat) => (
                  <div
                    key={chat.id}
                    className='rounded-lg border border-border bg-background p-4'
                  >
                    <p className='truncate font-medium'>{chat.title}</p>

                    <p className='mt-1 text-xs text-muted-foreground'>
                      {chat.createdAt.toLocaleDateString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* INSIGHTS */}

          <div className='rounded-xl border border-border bg-card p-6'>
            {" "}
            <div className='mb-5'>
              <h2 className='text-lg font-semibold'>Business insights</h2>

              <p className='text-sm text-muted-foreground'>
                Quick overview of your assistant
              </p>
            </div>
            <div className='space-y-4'>
              <div className='rounded-lg bg-muted p-4'>
                <p className='text-sm font-medium'>Customer engagement</p>

                <p className='mt-1 text-sm text-muted-foreground'>
                  Customers send an average of{" "}
                  <span className='font-semibold text-gray-700'>
                    {averageMessages}
                  </span>{" "}
                  messages per conversation.
                </p>
              </div>

              <div className='rounded-lg bg-muted p-4'>
                <p className='text-sm font-medium'>Questions answered</p>

                <p className='mt-1 text-sm text-muted-foreground'>
                  Your AI assistant has processed{" "}
                  <span className='font-semibold text-gray-700'>
                    {customerQuestions[0].count}
                  </span>{" "}
                  customer questions.
                </p>
              </div>

              <div className='rounded-lg bg-muted p-4'>
                <p className='text-sm font-medium'>
                  Knowledge-powered assistant
                </p>

                <p className='mt-1 text-sm text-muted-foreground'>
                  Customer conversations are connected to your business
                  knowledge base through RAG.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default page;
