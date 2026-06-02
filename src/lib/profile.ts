import { prisma } from "@/lib/prisma";

export async function getProfileBundle(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      skills: { orderBy: { name: "asc" } },
      work_experience: { orderBy: { start_date: "desc" } },
      education: { orderBy: { end_date: "desc" } },
      projects: true,
      certifications: true
    }
  });

  if (!user) return null;

  return {
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active
    },
    profile: user.profile,
    skills: user.skills,
    workExperience: user.work_experience,
    education: user.education,
    projects: user.projects,
    certifications: user.certifications
  };
}
