ALTER TABLE "document"
ADD COLUMN "storage_key" text;

ALTER TABLE "document"
ADD COLUMN "status" text DEFAULT 'pending' NOT NULL;

ALTER TABLE "document"
ADD COLUMN "error_message" text;