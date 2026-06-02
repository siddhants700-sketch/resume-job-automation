ALTER TABLE "User"
ADD COLUMN "password_reset_hash" TEXT,
ADD COLUMN "password_reset_expires_at" TIMESTAMP(3),
ADD COLUMN "password_reset_sent_at" TIMESTAMP(3),
ADD COLUMN "password_reset_attempts" INTEGER NOT NULL DEFAULT 0;
