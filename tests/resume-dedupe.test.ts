import assert from "node:assert/strict";
import test from "node:test";
import { CAREERPILOT_RESUME_TEMPLATE_KEY, generateTailoredResume, renderResumeWordBuffer, resumeToLines, type ResumeContent } from "../src/lib/resume";

test("resume generation merges duplicate experience and education records", async () => {
  process.env.OPENAI_API_KEY = "";
  const duplicateExperience = {
    company_name: "PwC",
    job_title: "Manager, Technology Risk",
    location: "Singapore",
    start_date: "Sep 2024",
    end_date: null,
    is_current: true,
    responsibilities: ["Led ITGC and SOX audits."],
    achievements: ["Improved audit cycle time."],
    tools_used: ["Power BI"],
    industry: "Professional Services"
  };
  const duplicateEducation = {
    school_name: "University of Mumbai",
    degree: "Bachelor of Engineering",
    field_of_study: "Information Technology",
    end_date: "May 2019"
  };
  const profile = {
    user: { full_name: "Siddhant Singh", email: "candidate@example.com" },
    profile: { years_of_experience: 6, current_title: "Technology Risk Manager" },
    skills: [{ name: "ITGC" }, { name: "SOX" }],
    workExperience: [
      duplicateExperience,
      {
        ...duplicateExperience,
        responsibilities: ["Led ITGC and SOX audits.", "Presented findings to stakeholders."],
        achievements: ["Improved audit cycle time."],
        tools_used: ["Power BI", "Excel"]
      }
    ],
    education: [duplicateEducation, { ...duplicateEducation }],
    projects: [],
    certifications: []
  };
  const job = {
    job_title: "IT Auditor",
    description: "Perform IT audits, evaluate controls, and communicate findings.",
    requirements: ["ITGC", "SOX", "stakeholder communication"],
    preferred_qualifications: []
  };

  const resume = await generateTailoredResume(profile, job);

  assert.equal(resume.workExperience.length, 1);
  assert.equal(resume.education.length, 1);
  assert.ok(resume.workExperience[0].bullets.some((bullet) => bullet.includes("Presented findings")));
  assert.ok(resume.workExperience[0].tools.includes("Excel"));
});

test("resume generation keeps candidates under 10 years on one page", async () => {
  process.env.OPENAI_API_KEY = "";
  const baseProfile = {
    user: { full_name: "Test Candidate", email: "candidate@example.com" },
    profile: { years_of_experience: 9, current_title: "IT Audit Manager" },
    skills: [{ name: "ITGC" }, { name: "SOX" }, { name: "Risk Assessment" }],
    workExperience: [{
      company_name: "Example Company",
      job_title: "IT Audit Manager",
      location: "Singapore",
      start_date: "2020",
      end_date: null,
      is_current: true,
      responsibilities: ["Led IT audits and control testing across enterprise systems."],
      achievements: ["Improved audit reporting and remediation tracking."],
      tools_used: ["Power BI", "SQL"],
      industry: "Technology"
    }],
    education: [{ school_name: "Example University", degree: "Bachelor of Engineering", field_of_study: "Information Technology", end_date: "2019" }],
    projects: [],
    certifications: []
  };
  const job = {
    job_title: "Internal IT Auditor",
    description: "Perform risk-based IT audits, test controls, and communicate findings.",
    requirements: ["ITGC", "SOX", "risk assessment"],
    preferred_qualifications: []
  };

  const onePage = await generateTailoredResume(baseProfile, job);
  const twoPage = await generateTailoredResume({ ...baseProfile, profile: { ...baseProfile.profile, years_of_experience: 10 } }, job);

  assert.equal(onePage.format.targetPages, 1);
  assert.equal(twoPage.format.targetPages, 2);
  assert.equal(onePage.format.templateKey, CAREERPILOT_RESUME_TEMPLATE_KEY);
  assert.equal(onePage.format.templateSource, "careerpilot_coded_renderer");
});

test("resume exports stay on the coded CareerPilot template regardless of imported sections", () => {
  const content: ResumeContent = {
    contact: { name: "Test Candidate", email: "candidate@example.com", phone: "555-0100" },
    targetRole: "Technology Risk Manager",
    headline: "Technology Risk Manager",
    professionalSummary: "Technology risk manager with experience in controls, audits, and stakeholder reporting.",
    coreSkills: ["ITGC", "SOX", "Risk Assessment"],
    workExperience: [{
      company_name: "Example Company",
      job_title: "Technology Risk Manager",
      dates: "2020 - Present",
      location: "Singapore",
      bullets: ["Led technology control testing and remediation tracking."],
      tools: ["Power BI"]
    }],
    projects: [{
      project_name: "Uploaded resume project section",
      description: "This should not change the CareerPilot output template.",
      technologies: ["React"],
      achievements: ["Built an imported project section."]
    }],
    education: [{ school_name: "Example University", degree: "Bachelor of Engineering", field_of_study: "Information Technology", end_date: "2019" }],
    certifications: [{ name: "Uploaded Certification" }],
    format: {
      targetPages: 1,
      reason: "Test format",
      generationMode: "deterministic_fallback",
      templateKey: CAREERPILOT_RESUME_TEMPLATE_KEY,
      templateSource: "careerpilot_coded_renderer"
    },
    ats: {
      score: 90,
      matchedKeywords: [],
      missingKeywords: [],
      addedKeywords: [],
      summary: "",
      recommendations: []
    }
  };

  const lines = resumeToLines(content);
  const joinedLines = lines.join("\n");
  assert.match(joinedLines, /PROFESSIONAL SUMMARY[\s\S]*CORE SKILLS[\s\S]*WORK EXPERIENCE[\s\S]*EDUCATION/);
  assert.doesNotMatch(joinedLines, /PROJECTS|CERTIFICATIONS|Uploaded resume project section|Uploaded Certification/);

  const word = renderResumeWordBuffer(content).toString("utf8");
  assert.match(word, /Professional Summary[\s\S]*Core Skills[\s\S]*Experience[\s\S]*Education/);
  assert.doesNotMatch(word, /Uploaded resume project section|Uploaded Certification/);
});
