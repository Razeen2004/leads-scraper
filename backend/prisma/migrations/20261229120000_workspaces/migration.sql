-- Workspaces: separate sets of leads, searches, collections, tasks, runs and activity. Existing data moves into one default workspace.
CREATE TABLE "Workspace" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkspaceMember" (
  "workspaceId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("workspaceId","userId")
);

INSERT INTO "Workspace" ("id","name")
VALUES ('ws_default', COALESCE((SELECT "value"->'general'->>'name' FROM "Setting" WHERE "key" = 'workspace'), 'Workspace'));

INSERT INTO "WorkspaceMember" ("workspaceId","userId") SELECT 'ws_default', "id" FROM "User";

ALTER TABLE "User" ADD COLUMN "activeWorkspaceId" TEXT;

ALTER TABLE "Search" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "Lead" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "Collection" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "Task" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "EngineRun" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "Audit" ADD COLUMN "workspaceId" TEXT;
ALTER TABLE "ActivityLog" ADD COLUMN "workspaceId" TEXT;

UPDATE "Search" SET "workspaceId" = 'ws_default';
UPDATE "Lead" SET "workspaceId" = 'ws_default';
UPDATE "Collection" SET "workspaceId" = 'ws_default';
UPDATE "Task" SET "workspaceId" = 'ws_default';
UPDATE "EngineRun" SET "workspaceId" = 'ws_default';
UPDATE "Audit" SET "workspaceId" = 'ws_default';
UPDATE "ActivityLog" SET "workspaceId" = 'ws_default';

ALTER TABLE "Search" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Lead" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Collection" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Task" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "EngineRun" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Audit" ALTER COLUMN "workspaceId" SET NOT NULL;
-- ActivityLog.workspaceId stays nullable: sign-ins and other account-level events belong to no workspace.

CREATE INDEX "Search_workspaceId_createdAt_idx" ON "Search"("workspaceId","createdAt");
CREATE INDEX "Lead_workspaceId_score_idx" ON "Lead"("workspaceId","score");
CREATE INDEX "Collection_workspaceId_idx" ON "Collection"("workspaceId");
CREATE INDEX "Task_workspaceId_idx" ON "Task"("workspaceId");
CREATE INDEX "EngineRun_workspaceId_engine_createdAt_idx" ON "EngineRun"("workspaceId","engine","createdAt");
CREATE INDEX "Audit_workspaceId_createdAt_idx" ON "Audit"("workspaceId","createdAt");
CREATE INDEX "ActivityLog_workspaceId_createdAt_idx" ON "ActivityLog"("workspaceId","createdAt");

ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Search" ADD CONSTRAINT "Search_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngineRun" ADD CONSTRAINT "EngineRun_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Audit" ADD CONSTRAINT "Audit_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
