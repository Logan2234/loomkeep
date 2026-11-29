-- WebauthnCredential.deviceType's CHECK becomes an enum, values kept
-- verbatim from SimpleWebAuthn's CredentialDeviceType.
CREATE TYPE "WebauthnDeviceType" AS ENUM ('singleDevice', 'multiDevice');

ALTER TABLE "WebauthnCredential" DROP CONSTRAINT "WebauthnCredential_deviceType_check";
ALTER TABLE "WebauthnCredential"
  ALTER COLUMN "deviceType" TYPE "WebauthnDeviceType" USING "deviceType"::"WebauthnDeviceType";
