import assert from "node:assert/strict";
import test from "node:test";
import { generateTailoredResume } from "../src/lib/resume";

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
