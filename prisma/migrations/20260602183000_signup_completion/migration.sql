ALTER TABLE "User"
ADD COLUMN "signup_completed_at" TIMESTAMP(3);

UPDATE "User"
SET "signup_completed_at" = CURRENT_TIMESTAMP
WHERE "email_verified_at" IS NOT NULL;
