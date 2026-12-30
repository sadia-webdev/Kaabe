import { embed } from "ai";
import { embeddingModel } from "@/lib/embeddings";
import { index } from "@/lib/pinecone";

export async function searchDocuments(query: string, businessId: string) {
  const { embedding } = await embed({
    model: embeddingModel,
    value: query,
  });

  const results = await index.query({
    vector: embedding,
    topK: 5,
    includeMetadata: true,
    filter: {
      businessId: {
        $eq: businessId,
      },
    },
  });

  console.log("[Kaabe RAG] Search diagnostics:", {
    query,
    businessId,
    totalMatches: results.matches.length,
    matches: results.matches.map((match) => ({
      id: match.id,
      score: match.score,
      text: match.metadata?.text,
    })),
  });

  const SIMILARITY_THRESHOLD = 0.5;

  return results.matches.filter(
    (match) => (match.score ?? 0) >= SIMILARITY_THRESHOLD,
  );
}
