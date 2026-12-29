"use client";

import { useState, useTransition } from "react";
import { generateKnowledgeRecommendations } from "@/app/dashboard/analytics/actions";

import { Button } from "@/components/ui/button";

export function KnowledgeRecommendations() {
  const [recommendations, setRecommendations] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleGenerate() {
    setError("");
    setRecommendations("");

    startTransition(async () => {
      try {
        const result = await generateKnowledgeRecommendations();

        if (!result.success) {
          setError(result.error ?? "Something went wrong. Please try again.");
          return;
        }

        setRecommendations(result.recommendations ?? "");
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className='rounded-xl border border-border bg-card p-6'>
      <div className='mb-5'>
        <h2 className='text-lg font-semibold'>
          Knowledge Base Recommendations
        </h2>

        <p className='text-sm text-muted-foreground'>
          Discover what information customers need you to add.
        </p>
      </div>

      <Button
        onClick={handleGenerate}
        disabled={isPending}
        className='bg-primary text-primary-foreground hover:bg-primary/90'
      >
        {isPending ? "Analyzing questions..." : "Generate recommendations"}
      </Button>

      {error && <p className='mt-4 text-sm text-destructive'>{error}</p>}

      {recommendations && (
        <div className='mt-5 whitespace-pre-wrap rounded-lg border border-border bg-muted p-4 text-sm leading-7 text-foreground'>
          {recommendations}
        </div>
      )}
    </div>
  );
}
