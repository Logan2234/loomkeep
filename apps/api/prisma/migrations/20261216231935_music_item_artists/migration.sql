-- CreateTable
CREATE TABLE "MusicItemArtist" (
    "musicItemId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "artistId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortName" TEXT NOT NULL,

    CONSTRAINT "MusicItemArtist_pkey" PRIMARY KEY ("musicItemId","position")
);

-- CreateIndex
CREATE INDEX "MusicItemArtist_artistId_idx" ON "MusicItemArtist"("artistId");

-- AddForeignKey
ALTER TABLE "MusicItemArtist" ADD CONSTRAINT "MusicItemArtist_musicItemId_fkey" FOREIGN KEY ("musicItemId") REFERENCES "MusicItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
