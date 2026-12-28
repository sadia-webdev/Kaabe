import { Pinecone } from "@pinecone-database/pinecone";

export const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

export const index = pinecone.index("kaabe");

export async function deleteDocumentVectors(
  documentId: string,
  _businessId: string,
) {
  const prefix = `${documentId}#`;

  const vectorIds: string[] = [];
  let paginationToken: string | undefined;

  // 1. Collect every matching vector ID across all pages
  do {
    const page = await index.listPaginated({
      prefix,
      limit: 100,
      paginationToken,
    });

    vectorIds.push(
      ...(page.vectors ?? []).flatMap((vector) =>
        vector.id === undefined ? [] : [vector.id],
      ),
    );

    paginationToken = page.pagination?.next;
  } while (paginationToken);

  // 2. Delete in batches
  for (let i = 0; i < vectorIds.length; i += 100) {
    await index.deleteMany(vectorIds.slice(i, i + 100));
  }

  return vectorIds.length;
}
