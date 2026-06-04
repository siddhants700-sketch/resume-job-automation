import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { apiError, ok, parseJson, requireRouteUser } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

const optionalString = z.string().trim().optional();

const resumeDetailsSchema = z.object({
  profile: z
    .object({
      phone: optionalString,
      location: optionalString,
      current_title: optionalString,
      years_of_experience: z.coerce.number().int().min(0).max(60).optional(),
      summary: optionalString
    })
    .optional(),
  skills: z.array(z.string().trim().min(1)).optional().default([]),
  experience: z
    .object({
      company_name: z.string().trim().min(1),
      job_title: z.string().trim().min(1),
      location: optionalString,
      start_date: optionalString,
      end_date: optionalString,
      is_current: z.boolean().optional().default(false),
      responsibilities: z.array(z.string().trim().min(1)).optional().default([]),
      achievements: z.array(z.string().trim().min(1)).optional().default([]),
      tools_used: z.array(z.string().trim().min(1)).optional().default([])
    })
    .optional(),
  education: z
    .object({
      school_name: z.string().trim().min(1),
      degree: z.string().trim().min(1),
      field_of_study: optionalString,
      end_date: optionalString
    })
    .optional()
});

function compactObject<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== null && !(typeof item === "string" && !item.trim()))
  ) as Partial<T>;
}

export async function POST(request: NextRequest) {
  const auth = await requireRouteUser(request);
  if (auth.response) return auth.response;

  try {
    const body = resumeDetailsSchema.parse(await parseJson(request));
    const profileData = compactObject(body.profile ?? {});
    const writes: Prisma.PrismaPromise<unknown>[] = [];

    if (Object.keys(profileData).length) {
      writes.push(
        prisma.userProfile.upsert({
          where: { user_id: auth.user.id },
          update: profileData,
          create: { user_id: auth.user.id, ...profileData }
        })
      );
    }

    body.skills.forEach((name) => {
      writes.push(
        prisma.skill.upsert({
          where: { user_id_name: { user_id: auth.user.id, name } },
          update: { name },
          create: { user_id: auth.user.id, name }
        })
      );
    });

    if (body.experience) {
      const hasDate = Boolean(body.experience.start_date || body.experience.end_date || body.experience.is_current);
      const bulletCount = body.experience.responsibilities.length + body.experience.achievements.length;
      if (!hasDate) return apiError("Add a start date, end date, or mark the role as current.", 400);
      if (bulletCount < 7) return apiError("Add at least 7 responsibility or achievement lines so the resume is not half empty.", 400);
      writes.push(
        prisma.workExperience.create({
          data: {
            user_id: auth.user.id,
            company_name: body.experience.company_name,
            job_title: body.experience.job_title,
            location: body.experience.location || null,
            start_date: body.experience.start_date || null,
            end_date: body.experience.end_date || null,
            is_current: body.experience.is_current,
            responsibilities: body.experience.responsibilities,
            achievements: body.experience.achievements,
            tools_used: body.experience.tools_used
          }
        })
      );
    }

    if (body.education) {
      writes.push(
        prisma.education.create({
          data: {
            user_id: auth.user.id,
            school_name: body.education.school_name,
            degree: body.education.degree,
            field_of_study: body.education.field_of_study || null,
            end_date: body.education.end_date || null
          }
        })
      );
    }

    if (!writes.length) return apiError("Add at least one resume detail before continuing.", 400);
    const saved = await prisma.$transaction(writes);
    await logAudit({
      userId: auth.user.id,
      action: "profile.resume_details.complete",
      entityType: "profile",
      entityId: auth.user.id,
      metadata: { saved: saved.length }
    });
    return ok({ saved: saved.length });
  } catch (error) {
    return apiError("Could not save resume details", 400, error instanceof Error ? error.message : error);
  }
}
