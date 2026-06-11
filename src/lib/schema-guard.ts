import { prisma } from "@/lib/prisma";

let ensured: Promise<void> | null = null;

// Heals deployments where the app code is newer than the database (for
// example when a deploy skipped `prisma migrate deploy`). The statement is
// idempotent and matches prisma/migrations/20260611170000_job_listing_external_apply_url.
export function ensureJobListingColumns() {
  if (!ensured) {
    ensured = prisma
      .$executeRawUnsafe('ALTER TABLE "JobListing" ADD COLUMN IF NOT EXISTS "external_apply_url" TEXT')
      .then(() => undefined)
      .catch((error: unknown) => {
        console.warn("schema_guard.job_listing_failed", error instanceof Error ? error.message : error);
      });
  }
  return ensured;
}
