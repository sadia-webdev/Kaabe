"use client";

import { Button } from "@/components/ui/button";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, UIMessage } from "ai";
import { MessageSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type ChatProps = {
  conversationId: string;
  initialMessages: UIMessage[];
  api?: string;
  body?: Record<string, unknown>;
};

export default function Chat({
  conversationId,
  initialMessages,
  api = "/api/chat",
  body = {},
}: ChatProps) {
  const [input, setInput] = useState("");
  const [activeConversationId, setActiveConversationId] =
    useState(conversationId);

  const router = useRouter();
  const isNewChat = initialMessages.length === 0;
  const hasSentFirstMessage = useRef(false);

  const { messages, sendMessage, setMessages, status, error, stop } = useChat({
    messages: initialMessages,
    transport: new DefaultChatTransport({
      api,
    }),
  });

  const [isLoadingHistory, setIsLoadingHistory] = useState(
    api === "/api/public/chat" && typeof body.slug === "string",
  );

  useEffect(() => {
    if (api !== "/api/public/chat") return;

    const slugValue = body.slug;

    if (typeof slugValue !== "string" || !slugValue) return;

    const slug: string = slugValue;

    let cancelled = false;

    async function loadHistory() {
      const storageKey = `kaabe-chat-${slug}`;
      const savedId = localStorage.getItem(storageKey);
      const activeId = savedId || conversationId;

      setActiveConversationId(activeId);

      if (!savedId) {
        localStorage.setItem(storageKey, activeId);
      }

      try {
        const params = new URLSearchParams({
          slug,
          conversationId: activeId,
        });

        const response = await fetch(
          `/api/public/chat/history?${params.toString()}`,
        );

        if (!response.ok) {
          throw new Error("Failed to load conversation history");
        }

        const history = await response.json();

        if (!cancelled) {
          setMessages(history);
        }
      } catch (error) {
        console.error("Could not restore chat history:", error);
      } finally {
        if (!cancelled) {
          setIsLoadingHistory(false);
        }
      }
    }

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [api, body.slug, conversationId, setMessages]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  useEffect(() => {
    if (isNewChat && hasSentFirstMessage.current && status === "ready") {
      hasSentFirstMessage.current = false;
      router.refresh();
    }
  }, [status, isNewChat, router]);

  return (
    <div className='flex min-h-screen bg-background p-4 text-foreground sm:p-6 md:p-10'>
      <div className='container  mx-auto flex flex-col'>
        {/* messages */}
        <div className='mb-10 flex-1 overflow-y-auto'>
          {messages.length === 0 && !isLoadingHistory && (
            <div className='flex h-full flex-col items-center justify-center text-center'>
              <div className='mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary'>
                <MessageSquare />
              </div>

              <h2 className='text-xl font-semibold text-foreground'>
                How can I help you today?
              </h2>

              <p className='mt-2 max-w-sm text-sm text-muted-foreground'>
                Ask me anything. I am here to help you find the information you
                need.
              </p>
            </div>
          )}

          {messages.map((message) => {
            const isUser = message.role === "user";

            return (
              <div
                key={message.id}
                className={`mb-6 flex ${
                  isUser ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-5 py-3 sm:max-w-[75%] ${
                    isUser
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm border border-border bg-card text-card-foreground"
                  }`}
                >
                  <p className='mb-2 text-xs font-semibold opacity-60'>
                    {isUser ? "You" : "Kaabe"}
                  </p>

                  {message.parts.map((part, index) =>
                    part.type === "text" ? (
                      <p
                        key={index}
                        className='whitespace-pre-wrap wrap-break-word text-sm leading-7'
                      >
                        {part.text}
                      </p>
                    ) : null,
                  )}
                </div>
              </div>
            );
          })}

          {status === "submitted" && (
            <div className='mb-6 flex justify-start'>
              <div className='rounded-2xl rounded-bl-sm border border-border bg-card px-5 py-3'>
                <p className='text-xs font-semibold text-muted-foreground'>
                  Kaabe
                </p>
                <p className='mt-1 animate-pulse text-sm text-muted-foreground'>
                  Thinking...
                </p>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* form */}
        {error && (
          <p className='mb-3 text-sm text-destructive'>
            Something went wrong: {error.message}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();

            if (!input.trim()) return;

            sendMessage(
              { text: input },
              {
                body: {
                  conversationId: activeConversationId,
                  ...body,
                },
              },
            );

            if (isNewChat && api === "/api/chat") {
              hasSentFirstMessage.current = true;
            }
            setInput("");
          }}
          className='flex items-end   gap-2 my-6'
        >
          <textarea
            rows={1}
            placeholder='Message Kaabe...'
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            className='min-h-12 max-h-36 flex-1 resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
          />

          <div className='flex gap-2'>
            {status === "streaming" && (
              <Button type='button' variant='outline' onClick={stop}>
                Stop
              </Button>
            )}

            <Button
              type='submit'
              disabled={isLoadingHistory || status !== "ready" || !input.trim()}
              className='cursor-pointer bg-primary px-6 py-6 text-primary-foreground hover:bg-primary/90'
            >
              {isLoadingHistory
                ? "Loading..."
                : status === "submitted"
                  ? "Thinking..."
                  : status === "streaming"
                    ? "Generating..."
                    : "Send"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
