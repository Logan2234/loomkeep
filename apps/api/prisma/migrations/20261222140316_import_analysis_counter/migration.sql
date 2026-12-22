-- CreateTable
CREATE TABLE "ImportAnalysisCounter" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ImportAnalysisCounter_pkey" PRIMARY KEY ("userId","day")
);

-- AddForeignKey
ALTER TABLE "ImportAnalysisCounter" ADD CONSTRAINT "ImportAnalysisCounter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
