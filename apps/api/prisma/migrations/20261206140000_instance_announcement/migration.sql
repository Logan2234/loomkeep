-- CreateTable
CREATE TABLE "InstanceAnnouncement" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "template" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "placement" TEXT NOT NULL DEFAULT 'all',
    "dismissible" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "maintenanceStart" TIMESTAMP(3),
    "maintenanceEnd" TIMESTAMP(3),
    "texts" JSONB NOT NULL DEFAULT '{}',
    "href" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstanceAnnouncement_pkey" PRIMARY KEY ("id")
);
