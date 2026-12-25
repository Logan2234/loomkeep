-- In their own migration: a value added to an enum can't be used in the
-- transaction that adds it, and the next one does.
ALTER TYPE "ExternalSource" ADD VALUE 'PODCAST_INDEX';
ALTER TYPE "WorkTargetType" ADD VALUE 'PODCAST';
