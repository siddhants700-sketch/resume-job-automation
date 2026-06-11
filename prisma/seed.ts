import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertUser({
  email,
  password,
  fullName,
  role
}: {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
}) {
  const password_hash = await bcrypt.hash(password, 12);

  return prisma.user.upsert({
    where: { email },
    update: {
      password_hash,
      full_name: fullName,
      role,
      is_active: true,
      signup_completed_at: new Date(),
      email_verified_at: new Date(),
      email_otp_hash: null,
      email_otp_expires_at: null,
      email_otp_sent_at: null,
      email_otp_attempts: 0,
      password_reset_hash: null,
      password_reset_expires_at: null,
      password_reset_sent_at: null,
      password_reset_attempts: 0
    },
    create: {
      email,
      password_hash,
      full_name: fullName,
      role,
      signup_completed_at: new Date(),
      email_verified_at: new Date()
    }
  });
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  const master = adminEmail && adminPassword
    ? await upsertUser({
        email: adminEmail,
        password: adminPassword,
        fullName: "CareerPilot Admin",
        role: "master_admin"
      })
    : null;

  const user = await upsertUser({
    email: (process.env.DEMO_USER_EMAIL || "user@example.com").trim().toLowerCase(),
    password: process.env.DEMO_USER_PASSWORD || "ExampleUser123!",
    fullName: "Jordan Rivera",
    role: "user"
  });

  await prisma.userProfile.upsert({
    where: { user_id: user.id },
    update: {},
    create: {
      user_id: user.id,
      phone: "+1 555 010 1830",
      location: "Chicago, IL",
      profession: "Product-minded software engineer",
      years_of_experience: 6,
      current_title: "Senior Full-Stack Engineer",
      desired_title: "Senior Software Engineer",
      summary:
        "Full-stack engineer focused on reliable product platforms, workflow automation, and measurable operational improvements.",
      linkedin_url: "https://www.linkedin.com/in/example",
      github_url: "https://github.com/example",
      work_authorization: "Authorized to work in the United States",
      visa_status: "No sponsorship required",
      notice_period: "2 weeks",
      expected_salary: "$150,000-$175,000",
      preferred_locations: ["Chicago", "Remote"],
      remote_preference: "remote",
      target_industries: ["SaaS", "Healthcare technology", "Fintech"],
      target_company_types: ["B2B SaaS", "Product-led companies"],
      top_achievements: [
        "Reduced manual operations time by 42% through internal workflow tooling",
        "Improved application performance by 31% on high-traffic user journeys",
        "Led a migration that reduced deployment failures by 25%"
      ],
      resume_style: "ATS-focused",
      open_to_relocation: false,
      reusable_answers: {
        workAuthorization: "I am authorized to work in the United States.",
        sponsorship: "I do not require visa sponsorship."
      }
    }
  });

  await prisma.$transaction([
    prisma.skill.deleteMany({ where: { user_id: user.id } }),
    prisma.workExperience.deleteMany({ where: { user_id: user.id } }),
    prisma.education.deleteMany({ where: { user_id: user.id } }),
    prisma.project.deleteMany({ where: { user_id: user.id } }),
    prisma.certification.deleteMany({ where: { user_id: user.id } }),
    prisma.jobListing.deleteMany({ where: { user_id: user.id } })
  ]);

  await prisma.skill.createMany({
    data: [
      { user_id: user.id, name: "TypeScript", category: "Technical", proficiency: "Advanced" },
      { user_id: user.id, name: "React", category: "Technical", proficiency: "Advanced" },
      { user_id: user.id, name: "Next.js", category: "Technical", proficiency: "Advanced" },
      { user_id: user.id, name: "Node.js", category: "Technical", proficiency: "Advanced" },
      { user_id: user.id, name: "PostgreSQL", category: "Technical", proficiency: "Advanced" },
      { user_id: user.id, name: "Prisma", category: "Technical", proficiency: "Intermediate" },
      { user_id: user.id, name: "Workflow automation", category: "Domain", proficiency: "Advanced" },
      { user_id: user.id, name: "Cross-functional leadership", category: "Soft", proficiency: "Advanced" }
    ],
    skipDuplicates: true
  });

  await prisma.workExperience.createMany({
    data: [
      {
        user_id: user.id,
        company_name: "Northstar Systems",
        job_title: "Senior Full-Stack Engineer",
        location: "Chicago, IL",
        start_date: "2021-03",
        is_current: true,
        responsibilities: [
          "Built internal workflow tools with React, Next.js, Node.js, and PostgreSQL",
          "Designed role-based access patterns for operational dashboards",
          "Partnered with product and operations teams to prioritize automation opportunities"
        ],
        achievements: [
          "Reduced manual operations time by 42%",
          "Cut deployment failures by 25% after improving release tooling",
          "Improved page performance by 31% across key dashboard routes"
        ],
        tools_used: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Prisma"],
        industry: "SaaS"
      },
      {
        user_id: user.id,
        company_name: "Lakefront Labs",
        job_title: "Software Engineer",
        location: "Remote",
        start_date: "2018-07",
        end_date: "2021-02",
        responsibilities: [
          "Developed APIs and frontend workflows for customer success teams",
          "Created dashboards that surfaced customer health and engagement signals"
        ],
        achievements: [
          "Launched a reporting workflow used by 120 internal users",
          "Reduced support escalations by 18% with clearer account visibility"
        ],
        tools_used: ["JavaScript", "React", "Express", "PostgreSQL"],
        industry: "B2B SaaS"
      }
    ],
    skipDuplicates: true
  });

  await prisma.education.createMany({
    data: [
      {
        user_id: user.id,
        school_name: "University of Illinois Chicago",
        degree: "Bachelor of Science",
        field_of_study: "Computer Science",
        end_date: "2018"
      }
    ],
    skipDuplicates: true
  });

  await prisma.project.createMany({
    data: [
      {
        user_id: user.id,
        project_name: "Application Workflow Assistant",
        description: "A guided workflow tool for collecting structured user inputs and generating review-ready records.",
        technologies: ["Next.js", "TypeScript", "PostgreSQL"],
        achievements: ["Reduced incomplete handoffs by 35%"],
        link: "https://example.com/workflow-assistant"
      }
    ],
    skipDuplicates: true
  });

  await prisma.jobListing.createMany({
    data: [
      {
        user_id: user.id,
        source: "Sample compliant search",
        company_name: "BrightPath Software",
        job_title: "Senior Software Engineer, Workflow Automation",
        location: "Remote, US",
        job_url: "https://example.com/jobs/brightpath-senior-engineer",
        description:
          "Build workflow automation products using TypeScript, React, Node.js, PostgreSQL, and strong product collaboration.",
        requirements: ["TypeScript", "React", "Node.js", "PostgreSQL", "Workflow automation"],
        preferred_qualifications: ["Next.js", "Prisma", "SaaS experience"],
        salary_range: "$145,000-$175,000",
        employment_type: "Full-time",
        remote_type: "remote",
        estimated_match_score: 92,
        application_method: "manual",
        status: "found"
      }
    ],
    skipDuplicates: true
  });

  await prisma.auditLog.create({
    data: {
      user_id: master?.id ?? user.id,
      action: "seed.completed",
      entity_type: "system",
      metadata: { demoUser: user.email, adminCreated: Boolean(master) }
    }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
