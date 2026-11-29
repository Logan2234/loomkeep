-- A user's second factors move off User into UserMfa, one row per user.
CREATE TABLE "UserMfa" (
    "userId" TEXT NOT NULL,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "totpSecretEnc" TEXT,
    "totpLastStep" INTEGER,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
    "passwordlessEnabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UserMfa_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "UserMfa" ADD CONSTRAINT "UserMfa_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "UserMfa" ("userId", "totpEnabled", "totpSecretEnc", "totpLastStep", "emailEnabled", "passwordlessEnabled")
SELECT "id", "mfaTotpEnabled", "mfaTotpSecretEnc", "mfaTotpLastStep", "mfaEmailEnabled", "passwordlessEnabled"
FROM "User";

ALTER TABLE "User"
  DROP COLUMN "mfaTotpEnabled",
  DROP COLUMN "mfaTotpSecretEnc",
  DROP COLUMN "mfaTotpLastStep",
  DROP COLUMN "mfaEmailEnabled",
  DROP COLUMN "passwordlessEnabled";
