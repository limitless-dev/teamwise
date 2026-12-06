-- What a Member works on (frontend, backend or both), so that the matching
-- Sub-tasks of a story can follow the person the story is assigned to.

-- AlterTable
ALTER TABLE "member" ADD COLUMN "disciplines" TEXT[] DEFAULT ARRAY[]::TEXT[];
