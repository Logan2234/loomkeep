-- AlterEnum
ALTER TYPE "SecurityEventType" ADD VALUE 'PASSWORD_RESET_LINK_ISSUED';

-- AlterTable
ALTER TABLE "InstanceSettings" ADD COLUMN     "inactiveAccountDeletionEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "instanceName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "privacyUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "redirectVisitorsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supportEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "termsUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "welcomeMessage" TEXT NOT NULL DEFAULT '';
