-- A library entry or a viewing keeps its work from being deleted, as a review
-- already did: a work deleted by hand or by a future code path used to take
-- every member's entries, viewings, loans and sessions with it, in silence.
-- A reply keeps its parent comment: comments are only ever tombstoned, and a
-- reply is another member's words (docs/adr/0003-data-model.md). No row
-- changes.

-- DropForeignKey
ALTER TABLE "BookEntry" DROP CONSTRAINT "BookEntry_bookItemId_fkey";

-- DropForeignKey
ALTER TABLE "Comment" DROP CONSTRAINT "Comment_parentId_fkey";

-- DropForeignKey
ALTER TABLE "EpisodeWatch" DROP CONSTRAINT "EpisodeWatch_episodeId_fkey";

-- DropForeignKey
ALTER TABLE "GameEntry" DROP CONSTRAINT "GameEntry_gameItemId_fkey";

-- DropForeignKey
ALTER TABLE "MediaEntry" DROP CONSTRAINT "MediaEntry_mediaItemId_fkey";

-- DropForeignKey
ALTER TABLE "MusicEntry" DROP CONSTRAINT "MusicEntry_musicItemId_fkey";

-- AddForeignKey
ALTER TABLE "BookEntry" ADD CONSTRAINT "BookEntry_bookItemId_fkey" FOREIGN KEY ("bookItemId") REFERENCES "BookItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameEntry" ADD CONSTRAINT "GameEntry_gameItemId_fkey" FOREIGN KEY ("gameItemId") REFERENCES "GameItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaEntry" ADD CONSTRAINT "MediaEntry_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EpisodeWatch" ADD CONSTRAINT "EpisodeWatch_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "Episode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MusicEntry" ADD CONSTRAINT "MusicEntry_musicItemId_fkey" FOREIGN KEY ("musicItemId") REFERENCES "MusicItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

