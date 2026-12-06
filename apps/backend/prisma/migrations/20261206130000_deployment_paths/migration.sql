-- A Promotion Path is now called a Deployment Path. The table, its key and
-- its constraints are renamed in place: every path the lead drew is kept.

-- RenameTable
ALTER TABLE "promotion_path" RENAME TO "deployment_path";

-- RenameConstraint
ALTER TABLE "deployment_path" RENAME CONSTRAINT "promotion_path_pkey" TO "deployment_path_pkey";
ALTER TABLE "deployment_path" RENAME CONSTRAINT "promotion_path_repositoryId_fkey" TO "deployment_path_repositoryId_fkey";
ALTER TABLE "deployment_path" RENAME CONSTRAINT "promotion_path_sourceEnvironmentId_fkey" TO "deployment_path_sourceEnvironmentId_fkey";
ALTER TABLE "deployment_path" RENAME CONSTRAINT "promotion_path_targetEnvironmentId_fkey" TO "deployment_path_targetEnvironmentId_fkey";

-- RenameIndex
ALTER INDEX "promotion_path_sourceEnvironmentId_targetEnvironmentId_key" RENAME TO "deployment_path_sourceEnvironmentId_targetEnvironmentId_key";
