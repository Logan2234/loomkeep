-- CreateTable
CREATE TABLE "InstanceSurvey" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shownAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "InstanceSurvey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostSurveyResponse" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "audience" TEXT,
    "hosting" TEXT,
    "source" TEXT,
    "reasons" TEXT[],
    "media" TEXT[],
    "previousTools" TEXT[],
    "missing" TEXT,
    "version" TEXT NOT NULL,
    "locale" TEXT,

    CONSTRAINT "SelfHostSurveyResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostSurveyContact" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "email" TEXT NOT NULL,

    CONSTRAINT "SelfHostSurveyContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SelfHostSurveyResponse_day_idx" ON "SelfHostSurveyResponse"("day");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostSurveyContact_email_key" ON "SelfHostSurveyContact"("email");

-- CreateIndex
CREATE INDEX "SelfHostSurveyContact_day_idx" ON "SelfHostSurveyContact"("day");

