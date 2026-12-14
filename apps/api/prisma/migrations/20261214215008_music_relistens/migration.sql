-- CreateTable
CREATE TABLE "MusicRelisten" (
    "id" TEXT NOT NULL,
    "musicEntryId" TEXT NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MusicRelisten_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MusicRelisten_musicEntryId_idx" ON "MusicRelisten"("musicEntryId");

-- AddForeignKey
ALTER TABLE "MusicRelisten" ADD CONSTRAINT "MusicRelisten_musicEntryId_fkey" FOREIGN KEY ("musicEntryId") REFERENCES "MusicEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
