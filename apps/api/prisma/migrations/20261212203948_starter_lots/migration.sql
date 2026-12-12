-- CreateTable
CREATE TABLE "StarterLot" (
    "userId" TEXT NOT NULL,
    "domain" "Domain" NOT NULL,
    "finished" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarterLot_pkey" PRIMARY KEY ("userId","domain")
);

-- AddForeignKey
ALTER TABLE "StarterLot" ADD CONSTRAINT "StarterLot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
