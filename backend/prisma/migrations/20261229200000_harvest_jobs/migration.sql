CREATE TABLE "HarvestJob" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "userId" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "budget" INTEGER NOT NULL,
  "contactBudget" INTEGER NOT NULL DEFAULT 0,
  "spent" INTEGER NOT NULL DEFAULT 0,
  "loggedSpent" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "pid" INTEGER,
  "outDir" TEXT NOT NULL,
  "queriesDone" INTEGER NOT NULL DEFAULT 0,
  "queriesTotal" INTEGER NOT NULL DEFAULT 0,
  "leads" INTEGER NOT NULL DEFAULT 0,
  "pure" INTEGER NOT NULL DEFAULT 0,
  "phase" TEXT NOT NULL DEFAULT '',
  "autoImport" BOOLEAN NOT NULL DEFAULT true,
  "importedAt" TIMESTAMP(3),
  "imported" JSONB,
  "tag" TEXT NOT NULL,
  "error" TEXT,
  "workspaceId" TEXT NOT NULL,
  CONSTRAINT "HarvestJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "HarvestJob_workspaceId_createdAt_idx" ON "HarvestJob"("workspaceId", "createdAt");
ALTER TABLE "HarvestJob" ADD CONSTRAINT "HarvestJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HarvestJob" ADD CONSTRAINT "HarvestJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
