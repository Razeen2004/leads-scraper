-- Credit limits are per day (UTC) instead of per month. Existing limits keep their number, the workspace-wide one becomes 100,000.
ALTER TABLE "CreditLimit" RENAME COLUMN "monthlyCredits" TO "dailyCredits";
UPDATE "CreditLimit" SET "dailyCredits" = 100000 WHERE "scope" = 'GLOBAL';
