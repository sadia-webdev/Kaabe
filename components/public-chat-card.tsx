"use client";

import { useState, useTransition } from "react";
import { Copy, ExternalLink, Globe, Loader2 } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { updateBusinessPublishing } from "@/app/dashboard/actions";

type PublicChatCardProps = {
  businessId: string;
  slug: string;
  isPublished: boolean;
};

export function PublicChatCard({
  businessId,
  slug,
  isPublished: initialPublished,
}: PublicChatCardProps) {
  const [published, setPublished] = useState(initialPublished);
  const [isPending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/chat/${slug}`
      : `/chat/${slug}`;

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/chat/${slug}`,
      );

      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function togglePublishing() {
    startTransition(async () => {
      try {
        const result = await updateBusinessPublishing(businessId, !published);

        setPublished(result);
      } catch (error) {
        console.error("Publishing update failed:", error);
      }
    });
  }

  return (
    <section className='rounded-2xl border border-border bg-card p-6 shadow-xs'>
      <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-start gap-3'>
          <div className='rounded-xl bg-primary/10 p-3 text-primary'>
            <Globe className='h-5 w-5' />
          </div>

          <div>
            <h2 className='font-bold text-foreground'>Public Chat</h2>
            <p className='mt-1 text-sm text-muted-foreground'>
              Share your AI assistant with your customers.
            </p>
          </div>
        </div>

        <span
          className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${
            published
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {published ? "Published" : "Unpublished"}
        </span>
      </div>

      <div className='mt-6'>
        <label className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
          Your public URL
        </label>

        <div className='mt-2 flex flex-col gap-2 sm:flex-row'>
          <div className='min-w-0 flex-1 truncate rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground'>
            {publicUrl}
          </div>

          <Button
            type='button'
            variant='outline'
            onClick={copyUrl}
            disabled={!published}
          >
            <Copy className='mr-2 h-4 w-4' />
            {copied ? "Copied!" : "Copy URL"}
          </Button>
        </div>
      </div>

      <div className='mt-5 flex flex-wrap gap-3'>
        <Button
          type='button'
          onClick={togglePublishing}
          disabled={isPending}
          className='bg-primary text-primary-foreground hover:bg-primary/90'
        >
          {isPending && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
          {published ? "Unpublish Chat" : "Publish Chat"}
        </Button>

        {published && (
          <Link
            href={`/chat/${slug}`}
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
          >
            <ExternalLink className='mr-2 h-4 w-4' />
            Preview Chat
          </Link>
        )}
      </div>
    </section>
  );
}
