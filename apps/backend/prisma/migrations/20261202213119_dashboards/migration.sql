-- CreateTable
CREATE TABLE "snapshot" (
    "kind" TEXT NOT NULL,
    "data" JSONB,
    "problems" JSONB NOT NULL DEFAULT '[]',
    "fetchedAt" TIMESTAMPTZ(6),
    "attemptedAt" TIMESTAMPTZ(6),
    "durationMs" INTEGER,
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "snapshot_pkey" PRIMARY KEY ("kind")
);

-- CreateTable
CREATE TABLE "attention_dismissal" (
    "itemKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attention_dismissal_pkey" PRIMARY KEY ("itemKey")
);

-- CreateTable
CREATE TABLE "coverage_point" (
    "id" UUID NOT NULL,
    "repositoryId" UUID NOT NULL,
    "pipelineId" INTEGER NOT NULL,
    "branch" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "measuredAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coverage_point_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_log" (
    "id" UUID NOT NULL,
    "system" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "succeeded" BOOLEAN NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "action_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_note" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "inputHash" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "coverage_point_repositoryId_measuredAt_idx" ON "coverage_point"("repositoryId", "measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "coverage_point_repositoryId_pipelineId_key" ON "coverage_point"("repositoryId", "pipelineId");

-- CreateIndex
CREATE INDEX "action_log_createdAt_idx" ON "action_log"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ai_note_kind_subject_key" ON "ai_note"("kind", "subject");

-- AddForeignKey
ALTER TABLE "coverage_point" ADD CONSTRAINT "coverage_point_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;
