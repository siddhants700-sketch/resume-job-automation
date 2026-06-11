import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { getProfileBundle } from "@/lib/profile";
import { jobSearchSchema } from "@/lib/validators";
import { searchJobs } from "@/lib/job-search";
import { ensureJobListingColumns } from "@/lib/schema-guard";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    await ensureJobListingColumns();
    const body = jobSearchSchema.parse(await parseJson(request));
    const profile = await getProfileBundle(auth.user.id);
    if (!profile) return apiError("User profile not found.", 404);

    await prisma.jobSearchPreference.create({
      data: {
        user_id: auth.user.id,
        target_job_title: body.target_job_title,
        keywords: body.keywords,
        excluded_keywords: body.excluded_keywords,
        location: body.location,
        remote_type: body.remote_type,
        industry: body.industry,
        salary_range: body.salary_range,
        experience_level: body.experience_level,
        requested_count: body.requested_count
      }
    });

    const results = await searchJobs(body, profile);
    const jobs = await Promise.all(
      results.map((job) =>
        prisma.jobListing.create({
          data: {
            user_id: auth.user.id,
            source: job.source,
            company_name: job.company_name,
            job_title: job.job_title,
            location: job.location,
            job_url: job.job_url,
            external_apply_url: job.external_apply_url ?? null,
            description: job.description,
            requirements: job.requirements,
            preferred_qualifications: job.preferred_qualifications,
            salary_range: job.salary_range,
            employment_type: job.employment_type,
            remote_type: job.remote_type,
            date_posted: job.date_posted,
            estimated_match_score: job.estimated_match_score,
            application_method: job.application_method
          }
        })
      )
    );

    await logAudit({
      userId: auth.user.id,
      action: "jobs.search",
      entityType: "job_search",
      metadata: { query: body.target_job_title, count: jobs.length }
    });

    return ok({ jobs });
  } catch (error) {
    return apiError("Job search failed", 400, error instanceof Error ? error.message : error);
  }
}
