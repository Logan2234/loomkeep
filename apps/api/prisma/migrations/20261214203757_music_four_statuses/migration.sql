-- AlterEnum
-- Positions keep the enum in lifecycle order, like GameStatus and BookStatus.
ALTER TYPE "MusicStatus" ADD VALUE 'LISTENING' AFTER 'TO_LISTEN';
ALTER TYPE "MusicStatus" ADD VALUE 'DROPPED' AFTER 'LISTENED';
