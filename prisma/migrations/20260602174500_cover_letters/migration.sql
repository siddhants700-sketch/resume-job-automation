ALTER TABLE "GeneratedResume"
ADD COLUMN "cover_letter_title" TEXT,
ADD COLUMN "cover_letter_json" JSONB,
ADD COLUMN "cover_letter_pdf_url" TEXT,
ADD COLUMN "cover_letter_created_at" TIMESTAMP(3);
