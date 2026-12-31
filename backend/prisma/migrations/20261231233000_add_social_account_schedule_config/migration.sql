-- Add per-account configurable schedule settings (YouTube Long-Form fixed days/times, Short-Form targets, 6h minimum gap)
ALTER TABLE "SocialAccount" ADD COLUMN IF NOT EXISTS "scheduleConfig" JSONB;
