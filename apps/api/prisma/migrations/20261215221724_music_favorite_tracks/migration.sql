-- CreateTable
CREATE TABLE "MusicFavoriteTrack" (
    "id" TEXT NOT NULL,
    "musicEntryId" TEXT NOT NULL,
    "recordingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MusicFavoriteTrack_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MusicFavoriteTrack_musicEntryId_recordingId_key" ON "MusicFavoriteTrack"("musicEntryId", "recordingId");

-- AddForeignKey
ALTER TABLE "MusicFavoriteTrack" ADD CONSTRAINT "MusicFavoriteTrack_musicEntryId_fkey" FOREIGN KEY ("musicEntryId") REFERENCES "MusicEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
