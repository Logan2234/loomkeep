-- A new instance starts closed to sign-ups (its first account still gets in).
-- The row an existing instance already has keeps its value.
ALTER TABLE "InstanceSettings" ALTER COLUMN "registrationEnabled" SET DEFAULT false;
