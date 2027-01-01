-- Positions keep the enums in lifecycle order.
ALTER TYPE "GameStatus" ADD VALUE 'ONGOING' AFTER 'PLAYING';
ALTER TYPE "GameStatus" ADD VALUE 'PAUSED' AFTER 'ONGOING';
ALTER TYPE "BookStatus" ADD VALUE 'PAUSED' AFTER 'READING';
