import { inngest } from "./client";
import { db } from "@/db/drizzle";
import { document } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { downloadFile } from "@/lib/storage";
import { embeddingModel } from "@/lib/embeddings";
import { embedMany } from "ai";
import { index } from "@/lib/pinecone";

export const processDocument = inngest.createFunction(
  {
    id: "process-document",
    retries: 0,
    triggers: {
      event: "knowledge/document.uploaded",
    },
  },

  async ({ event, step }) => {
    const { documentId } = event.data;

    // 1. Find the document in PostgreSQL
    const result = await db
      .select()
      .from(document)
      .where(eq(document.id, documentId))
      .limit(1);

    if (result.length === 0) {
      throw new Error("Document not found");
    }

    const currentDocument = result[0];

    if (!currentDocument.storageKey) {
      throw new Error("Document has no R2 storage key");
    }

    // 2. Update status
    const claimed = await db
      .update(document)
      .set({
        status: "processing",
        errorMessage: null,
      })
      .where(and(eq(document.id, documentId), eq(document.status, "pending")))
      .returning({ id: document.id });

    if (claimed.length === 0) {
      return {
        success: false,
        message: "Document is no longer available for processing.",
      };
    }

    try {
      const latestDocument = await db
        .select({ status: document.status })
        .from(document)
        .where(eq(document.id, documentId))
        .limit(1);

      if (
        latestDocument.length === 0 ||
        latestDocument[0].status !== "processing"
      ) {
        return {
          success: false,
          message: "Document is no longer available for processing.",
        };
      }

      // 3. Download original PDF from R2
      const chunkCount = await step.run("extract-embed-and-store", async () => {
        const fileBytes = await downloadFile(currentDocument.storageKey!);

        const arrayBuffer = fileBytes.buffer.slice(
          fileBytes.byteOffset,
          fileBytes.byteOffset + fileBytes.byteLength,
        ) as ArrayBuffer;

        const blob = new Blob([arrayBuffer], {
          type: "application/pdf",
        });

        const { PDFLoader } =
          await import("@langchain/community/document_loaders/fs/pdf");

        const loader = new PDFLoader(blob);
        const pages = await loader.load();

        const fullText = pages
          .map((page) => page.pageContent.trim())
          .filter(Boolean)
          .join("\n\n");

        if (!fullText) {
          throw new Error("No text could be extracted from this PDF.");
        }

        // 4. Split PDF text into chunks
        const { RecursiveCharacterTextSplitter } =
          await import("@langchain/textsplitters");

        const splitter = new RecursiveCharacterTextSplitter({
          chunkSize: 1000,
          chunkOverlap: 200,
          separators: ["\n\n\n", "\n\n", "\n", ". ", " ", ""],
        });

        const chunks = await splitter.splitDocuments(pages);

        // 5. Generate embeddings
        const result = await embedMany({
          model: embeddingModel,
          values: chunks.map((chunk) => chunk.pageContent),
        });

        // 6. Save vectors in Pinecone
        const records = chunks.map((chunk, i) => ({
          id: `${documentId}#${i}`,
          values: result.embeddings[i],
          metadata: {
            businessId: currentDocument.businessId,
            documentId,
            text: chunk.pageContent,
          },
        }));

        const stillProcessing = await db
          .select({ id: document.id })
          .from(document)
          .where(
            and(eq(document.id, documentId), eq(document.status, "processing")),
          )
          .limit(1);

        if (stillProcessing.length === 0) {
          return 0;
        }

        await index.upsert(records);

        return chunks.length;
      });

      // 7. Mark document as completed
      await db
        .update(document)
        .set({
          status: "completed",
          errorMessage: null,
        })
        .where(eq(document.id, documentId));

      return {
        success: true,
        documentId,
        chunkCount,
      };
    } catch (error) {
      // 8. Mark document as failed
      const message =
        error instanceof Error ? error.message : "Unknown processing error";

      await db
        .update(document)
        .set({
          status: "failed",
          errorMessage: message,
        })
        .where(eq(document.id, documentId));

      throw error;
    }
  },
);
