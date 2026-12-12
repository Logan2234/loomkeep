-- CreateEnum
CREATE TYPE "StarterCardKind" AS ENUM ('MOVIE', 'SERIES', 'ANIME', 'GAME', 'BOOK');

-- CreateTable
CREATE TABLE "StarterSkip" (
    "userId" TEXT NOT NULL,
    "kind" "StarterCardKind" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StarterSkip_pkey" PRIMARY KEY ("userId","kind","sourceId")
);

-- AddForeignKey
ALTER TABLE "StarterSkip" ADD CONSTRAINT "StarterSkip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
