-- CreateEnum
CREATE TYPE "EngineRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED');

-- AlterTable
ALTER TABLE "ApiCall" ADD COLUMN     "runId" TEXT;

-- CreateTable
CREATE TABLE "EngineRun" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "input" JSONB NOT NULL,
    "budget" INTEGER NOT NULL,
    "spent" INTEGER NOT NULL DEFAULT 0,
    "status" "EngineRunStatus" NOT NULL DEFAULT 'QUEUED',
    "summary" JSONB NOT NULL DEFAULT '{}',
    "note" TEXT,

    CONSTRAINT "EngineRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngineRecord" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "runId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "score" INTEGER,
    "data" JSONB NOT NULL,

    CONSTRAINT "EngineRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EngineRun_engine_createdAt_idx" ON "EngineRun"("engine", "createdAt");

-- CreateIndex
CREATE INDEX "EngineRun_userId_createdAt_idx" ON "EngineRun"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "EngineRecord_runId_kind_idx" ON "EngineRecord"("runId", "kind");

-- CreateIndex
CREATE INDEX "EngineRecord_kind_key_idx" ON "EngineRecord"("kind", "key");

-- AddForeignKey
ALTER TABLE "ApiCall" ADD CONSTRAINT "ApiCall_runId_fkey" FOREIGN KEY ("runId") REFERENCES "EngineRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineRun" ADD CONSTRAINT "EngineRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineRecord" ADD CONSTRAINT "EngineRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "EngineRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
