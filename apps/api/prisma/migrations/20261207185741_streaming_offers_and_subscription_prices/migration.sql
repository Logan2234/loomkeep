-- AlterTable
ALTER TABLE "MediaItem" ADD COLUMN     "offersSyncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MediaStreamingOffer" (
    "mediaItemId" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "providerId" INTEGER NOT NULL,

    CONSTRAINT "MediaStreamingOffer_pkey" PRIMARY KEY ("mediaItemId","region","providerId")
);

-- CreateTable
CREATE TABLE "UserSubscriptionPrice" (
    "userId" TEXT NOT NULL,
    "providerId" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSubscriptionPrice_pkey" PRIMARY KEY ("userId","providerId")
);

-- CreateIndex
CREATE INDEX "MediaStreamingOffer_region_providerId_idx" ON "MediaStreamingOffer"("region", "providerId");

-- AddForeignKey
ALTER TABLE "MediaStreamingOffer" ADD CONSTRAINT "MediaStreamingOffer_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSubscriptionPrice" ADD CONSTRAINT "UserSubscriptionPrice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
