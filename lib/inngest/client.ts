import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "kaabe",
});

export async function testInngest() {
  await inngest.send({
    name: "knowledge/document.uploaded",
    data: {
      documentId: "test-document-123",
      businessId: "test-business-123",
    },
  });
}