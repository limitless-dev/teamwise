-- What the lead says of a Repository beyond where it is: a Title of their
-- own, its place among its Project's Repositories, what it is Excluded from,
-- and the Categories it carries.

-- AlterTable
ALTER TABLE "repository" ADD COLUMN "title" TEXT,
ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "excluded" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Repositories were listed by GitLab path until now; they start in that order.
UPDATE "repository" AS r SET "position" = ordered.place
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "projectId" ORDER BY "gitlabPath") - 1 AS place
  FROM "repository"
) AS ordered
WHERE r."id" = ordered."id";

-- CreateTable
CREATE TABLE "category" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "startsWithout" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repository_category" (
    "repositoryId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "repository_category_pkey" PRIMARY KEY ("repositoryId","categoryId")
);

-- CreateIndex
CREATE UNIQUE INDEX "category_name_key" ON "category"("name");

-- AddForeignKey
ALTER TABLE "repository_category" ADD CONSTRAINT "repository_category_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repository_category" ADD CONSTRAINT "repository_category_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The Categories the lead starts with; none says what a Repository starts without.
INSERT INTO "category" ("id", "name", "position", "updatedAt") VALUES
  (gen_random_uuid(), 'Frontend', 0, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Backend', 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Mobile', 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Infrastructure', 3, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Library', 4, CURRENT_TIMESTAMP);
