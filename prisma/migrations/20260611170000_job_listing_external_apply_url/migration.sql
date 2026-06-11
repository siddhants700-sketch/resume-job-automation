-- AlterTable (idempotent: the app can also self-heal this column at runtime)
ALTER TABLE "JobListing" ADD COLUMN IF NOT EXISTS "external_apply_url" TEXT;
