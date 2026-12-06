-- One row per finished pipeline now holds its tests and duration as well as
-- its coverage, so `coverage_point` becomes `pipeline_run`.

-- CreateTable
CREATE TABLE "pipeline_run" (
    "id" UUID NOT NULL,
    "repositoryId" UUID NOT NULL,
    "pipelineId" INTEGER NOT NULL,
    "branch" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "measuredAt" TIMESTAMPTZ(6) NOT NULL,
    "coverage" DOUBLE PRECISION,
    "testTotal" INTEGER,
    "testFailed" INTEGER,
    "testSkipped" INTEGER,
    "testSeconds" DOUBLE PRECISION,
    "pipelineSeconds" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pipeline_run_pkey" PRIMARY KEY ("id")
);

-- Keep the coverage readings already collected. "carried" marks a row whose
-- tests and duration were never read; the collector reads them when the
-- pipeline is still among the recent ones.
INSERT INTO "pipeline_run" ("id", "repositoryId", "pipelineId", "branch", "status", "measuredAt", "coverage", "createdAt")
SELECT "id", "repositoryId", "pipelineId", "branch", 'carried', "measuredAt", "value", "createdAt"
FROM "coverage_point";

-- DropForeignKey
ALTER TABLE "coverage_point" DROP CONSTRAINT "coverage_point_repositoryId_fkey";

-- DropTable
DROP TABLE "coverage_point";

-- CreateIndex
CREATE INDEX "pipeline_run_repositoryId_measuredAt_idx" ON "pipeline_run"("repositoryId", "measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_run_repositoryId_pipelineId_key" ON "pipeline_run"("repositoryId", "pipelineId");

-- AddForeignKey
ALTER TABLE "pipeline_run" ADD CONSTRAINT "pipeline_run_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;
