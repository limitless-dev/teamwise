-- What the Insights need of their own: the lead's Areas, what the lead said
-- of each Author, and what the lead did about each Finding.

-- CreateEnum
CREATE TYPE "AuthorStanding" AS ENUM ('MEMBER', 'LEFT', 'IGNORED');

-- CreateEnum
CREATE TYPE "FindingStanding" AS ENUM ('TRACKED', 'ACCEPTED');

-- CreateTable
CREATE TABLE "area" (
    "id" UUID NOT NULL,
    "repositoryId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "paths" TEXT[],
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "author" (
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "standing" "AuthorStanding" NOT NULL,
    "memberId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "author_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "finding_state" (
    "key" TEXT NOT NULL,
    "standing" "FindingStanding" NOT NULL,
    "reason" TEXT,
    "issueKey" TEXT,
    "baseline" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "finding_state_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "area_repositoryId_name_key" ON "area"("repositoryId", "name");

-- AddForeignKey
ALTER TABLE "area" ADD CONSTRAINT "area_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "author" ADD CONSTRAINT "author_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
