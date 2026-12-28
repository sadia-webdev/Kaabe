"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, UIMessage } from "ai";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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
  const [isNewChat] = useState(initialMessages.length === 0);

  const { messages, sendMessage, setMessages } = useChat({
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

  return (
    <div className='flex  min-h-screen p-12'>
      <div className='container  mx-auto flex flex-col'>
        {/* messages */}
        <div className='flex-1 mb-10  overflow-y-auto'>
          {messages.map((message, i) => (
            <div
              key={`${message.id}-${i}`}
              className={
                message.role === "user"
                  ? "flex justify-end"
                  : "flex justify-start"
              }
            >
              <div
                className={`max-w-md rounded-lg px-6 py-1 ${
                  message.role === "user"
                    ? "bg-accent text-white"
                    : "text-accent"
                }`}
              >
                {message.parts.map((part, i) =>
                  part.type === "text" ? <div key={i}>{part.text}</div> : null,
                )}
              </div>
            </div>
          ))}
        </div>

        {/* form */}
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
              setTimeout(() => {
                router.refresh();
              }, 500);
            }
            setInput("");
          }}
          className='flex items-end   gap-2 my-6'
        >
          <Input
            className='py-6 focus:border-0 rounded-full bg-white text-accent'
            type='text'
            placeholder='ask anything'
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />

          <Button
            type='submit'
            disabled={isLoadingHistory}
            className='cursor-pointer bg-accent px-6 py-6 hover:bg-accent/80'
          >
            {isLoadingHistory ? "Loading..." : "Send"}
          </Button>
        </form>
      </div>
    </div>
  );
}
