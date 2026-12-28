import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const accountId = process.env.R2_ACCOUNT_ID!;
const bucketName = process.env.R2_BUCKET_NAME!;

export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

export async function uploadFile(
  file: File,
  businessId: string,
  documentId: string,
) {
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

  const key = `business/${businessId}/documents/${documentId}/${safeFileName}`;

  await r2.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: new Uint8Array(await file.arrayBuffer()),
      ContentType: file.type,
    }),
  );

  return key;
}

export async function downloadFile(key: string) {
  const response = await r2.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new Error("File not found in R2");
  }

  return response.Body.transformToByteArray();
}




export async function deleteFile(key: string) {
  await r2.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );
}

export async function getFileUrl(key: string, fileName: string) {
  const safeFileName = fileName.replace(/["\\]/g, "_");

  return getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
      ResponseContentType: "application/pdf",
      ResponseContentDisposition: `inline; filename="${safeFileName}"`,
    }),
    { expiresIn: 300 },
  );
}
