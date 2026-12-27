-- Told the cycles rebuilt from a bare count ("read 3 times") from the ones
-- followed for real. Written since the first tracking cycles, never read.
ALTER TABLE "BookReading" DROP COLUMN "legacyIncomplete";
ALTER TABLE "GamePlaythrough" DROP COLUMN "legacyIncomplete";
