-- AlterTable
ALTER TABLE "NewsletterSend" ADD COLUMN     "failedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "interrupted" BOOLEAN NOT NULL DEFAULT false;
