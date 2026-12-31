-- AlterTable
ALTER TABLE "BlogPost" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "category" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "destination" TEXT NOT NULL DEFAULT 'PLATFORM',
ADD COLUMN     "externalCommitSha" TEXT,
ADD COLUMN     "externalUrl" TEXT,
ADD COLUMN     "lastError" TEXT,
ADD COLUMN     "readingTimeMinutes" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "scheduledAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" TEXT,
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "userId" TEXT;

-- CreateTable
CREATE TABLE "PersonalSiteConfig" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteName" TEXT NOT NULL DEFAULT 'Jawad Iqbal Engineering Blog',
    "siteUrl" TEXT NOT NULL DEFAULT 'https://jawad-iqbal.vercel.app',
    "githubOwner" TEXT NOT NULL DEFAULT 'jawad-stack',
    "githubRepo" TEXT NOT NULL DEFAULT 'Portfolio-Website',
    "githubBranch" TEXT NOT NULL DEFAULT 'main',
    "postsFilePath" TEXT NOT NULL DEFAULT 'src/data/blog/posts.json',
    "githubTokenEncrypted" TEXT,
    "toneOfVoice" TEXT NOT NULL DEFAULT 'Authentic, practical, senior full-stack software engineer sharing real-world production lessons without hype.',
    "topics" TEXT[] DEFAULT ARRAY['React.js & Next.js Performance', 'Node.js & Express Architecture', 'TypeScript & Full-Stack Patterns', 'PostgreSQL, Prisma & MongoDB', 'AI Agents, LangGraph & Gemini Workflows', 'Web Performance & Technical SEO']::TEXT[],
    "postsPerWeek" INTEGER NOT NULL DEFAULT 2,
    "postingDays" INTEGER[] DEFAULT ARRAY[2, 6]::INTEGER[],
    "postingTime" TEXT NOT NULL DEFAULT '10:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "autoPublish" BOOLEAN NOT NULL DEFAULT true,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "lastGeneratedAt" TIMESTAMP(3),
    "lastPublishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalSiteConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PersonalSiteConfig_userId_key" ON "PersonalSiteConfig"("userId");

-- CreateIndex
CREATE INDEX "BlogPost_destination_status_scheduledAt_idx" ON "BlogPost"("destination", "status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "BlogPost" ADD CONSTRAINT "BlogPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSiteConfig" ADD CONSTRAINT "PersonalSiteConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
