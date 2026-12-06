-- A note is now kept each time it is written, so a Merge Request shows every
-- summary made of it, who asked for it and which commit it was written from.

-- DropIndex
DROP INDEX "ai_note_kind_subject_key";

-- AlterTable
ALTER TABLE "ai_note" ADD COLUMN "revision" TEXT,
ADD COLUMN "ranByUsername" TEXT,
ADD COLUMN "ranByName" TEXT;

-- CreateIndex
CREATE INDEX "ai_note_kind_subject_createdAt_idx" ON "ai_note"("kind", "subject", "createdAt");
