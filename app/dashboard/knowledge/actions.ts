"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { business, document } from "@/db/schema";
import { inngest } from "@/lib/inngest/client";
import { uploadFile, getFileUrl, deleteFile } from "@/lib/storage";
import { deleteDocumentVectors } from "@/lib/pinecone";

export type UploadState = {
  status: "idle" | "queued" | "error";
  documentId?: string;
  message?: string;
};

export async function uploadDocument(
  _prevState: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const file = formData.get("file");

  if (!(file instanceof File)) {
    throw new Error("No file uploaded");
  }

  if (file.type !== "application/pdf") {
    throw new Error("Only PDF files are allowed");
  }

  const userBusiness = await db
    .select()
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (userBusiness.length === 0) {
    throw new Error("Business not found");
  }

  const currentBusiness = userBusiness[0];
  const documentId = crypto.randomUUID();

  // 1. Upload original PDF to Cloudflare R2
  const storageKey = await uploadFile(file, currentBusiness.id, documentId);

  // 2. Save document information in PostgreSQL
  await db.insert(document).values({
    id: documentId,
    name: file.name,
    fileType: file.type,
    businessId: currentBusiness.id,
    storageKey,
    status: "pending",
  });

  // 3. Tell Inngest to process the document
  await inngest.send({
    name: "knowledge/document.uploaded",
    data: {
      documentId,
    },
  });
  return {
    status: "queued",
    documentId,
    message: "Your document has been uploaded and processing has started.",
  };
}

export async function getDocumentStatus(documentId: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const result = await db
    .select({
      id: document.id,
      name: document.name,
      status: document.status,
      errorMessage: document.errorMessage,
    })
    .from(document)
    .innerJoin(business, eq(document.businessId, business.id))
    .where(
      and(eq(document.id, documentId), eq(business.userId, session.user.id)),
    )
    .limit(1);

  if (result.length === 0) {
    return null;
  }

  return result[0];
}

export async function getBusinessDocuments() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const result = await db
    .select({
      id: document.id,
      name: document.name,
      fileType: document.fileType,
      status: document.status,
      errorMessage: document.errorMessage,
      createdAt: document.createdAt,
    })
    .from(document)
    .innerJoin(business, eq(document.businessId, business.id))
    .where(eq(business.userId, session.user.id))
    .orderBy(desc(document.createdAt));

  return result;
}

export async function getDocumentFileUrl(documentId: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const result = await db
    .select({
      name: document.name,
      storageKey: document.storageKey,
    })
    .from(document)
    .innerJoin(business, eq(document.businessId, business.id))
    .where(
      and(eq(document.id, documentId), eq(business.userId, session.user.id)),
    )
    .limit(1);

  if (!result.length || !result[0].storageKey) {
    throw new Error("Document not found.");
  }

  return getFileUrl(result[0].storageKey, result[0].name);
}

export async function deleteDocument(documentId: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  // 1. Find document and verify ownership
  const result = await db
    .select({
      id: document.id,
      businessId: document.businessId,
      storageKey: document.storageKey,
      status: document.status,
    })
    .from(document)
    .innerJoin(business, eq(document.businessId, business.id))
    .where(
      and(eq(document.id, documentId), eq(business.userId, session.user.id)),
    )
    .limit(1);

  if (result.length === 0) {
    throw new Error("Document not found.");
  }

  const currentDocument = result[0];

  // 2. Don't delete a document while it's processing
  if (
    currentDocument.status === "processing" ||
    currentDocument.status === "deleting"
  ) {
    throw new Error("This document is currently processing. Try again later.");
  }

  // 3. Mark it as deleting
  const claimed = await db
    .update(document)
    .set({ status: "deleting" })
    .where(
      and(
        eq(document.id, documentId),
        eq(document.status, currentDocument.status),
      ),
    )
    .returning({ id: document.id });

  if (claimed.length === 0) {
    throw new Error("Document status changed. Please refresh and try again.");
  }

  try {
    // 4. Delete vectors
    await deleteDocumentVectors(currentDocument.id, currentDocument.businessId);

    // 5. Delete original file from R2
    if (currentDocument.storageKey) {
      await deleteFile(currentDocument.storageKey);
    }

    // 6. Delete database record
    await db.delete(document).where(eq(document.id, documentId));

    return { success: true };
  } catch (error) {
    console.error("Document deletion failed:", error);

    // Keep the record so cleanup can be retried
    await db
      .update(document)
      .set({
        status: "failed",
        errorMessage: "Deletion failed. Please try again.",
      })
      .where(eq(document.id, documentId));

    throw new Error("Could not completely delete this document.");
  }
}

export async function getDocumentUrl(documentId: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const result = await db
    .select({
      id: document.id,
      name: document.name,
      storageKey: document.storageKey,
    })
    .from(document)
    .innerJoin(business, eq(document.businessId, business.id))
    .where(
      and(eq(document.id, documentId), eq(business.userId, session.user.id)),
    )
    .limit(1);

  if (result.length === 0 || !result[0].storageKey) {
    throw new Error("Document not found.");
  }

  const fileUrl = await getFileUrl(result[0].storageKey, result[0].name);

  return fileUrl;
}
