-- CreateTable
CREATE TABLE "GameEntryAddon" (
    "id" TEXT NOT NULL,
    "gameEntryId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameEntryAddon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GameEntryAddon_gameEntryId_sourceId_key" ON "GameEntryAddon"("gameEntryId", "sourceId");

-- AddForeignKey
ALTER TABLE "GameEntryAddon" ADD CONSTRAINT "GameEntryAddon_gameEntryId_fkey" FOREIGN KEY ("gameEntryId") REFERENCES "GameEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
