import assert from "node:assert/strict";
import test from "node:test";
import { CAREERPILOT_RESUME_TEMPLATE_KEY, generateTailoredResume, renderResumePdfBuffer, renderResumeWordBuffer, resumeToLines, type ResumeContent } from "../src/lib/resume";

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
    }, {
      company_name: "Older Company",
      job_title: "Older Role",
      dates: "2018 - 2020",
      location: "Mumbai",
      bullets: ["Aligned resume narrative to this job posting.", "This older role should not appear on a strict one-page output."],
      tools: []
    }, {
      company_name: "Extra Uploaded Employer",
      job_title: "Extra Uploaded Role",
      dates: "2016 - 2018",
      location: "Mumbai",
      bullets: ["This uploaded source shape should not change the renderer."],
      tools: []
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
      requiredMatches: [],
      preferredMatches: [],
      summary: "",
      recommendations: [],
      breakdown: {}
    }
  };

  const lines = resumeToLines(content);
  const joinedLines = lines.join("\n");
  assert.match(joinedLines, /PROFESSIONAL SUMMARY[\s\S]*CORE SKILLS[\s\S]*WORK EXPERIENCE[\s\S]*EDUCATION/);
  assert.match(joinedLines, /555-0100 - candidate@example\.com/);
  assert.doesNotMatch(joinedLines, /PROJECTS|CERTIFICATIONS|Uploaded resume project section|Uploaded Certification|Aligned resume narrative|Extra Uploaded Employer/);

  const word = renderResumeWordBuffer(content).toString("utf8");
  assert.match(word, /Professional Summary[\s\S]*Core Skills[\s\S]*Experience[\s\S]*Education/);
  assert.match(word, /555-0100 - candidate@example\.com/);
  assert.doesNotMatch(word, /Uploaded resume project section|Uploaded Certification|Aligned resume narrative|Extra Uploaded Employer/);

  const pdf = renderResumePdfBuffer(content).toString("latin1");
  assert.match(pdf, /555-0100 - candidate@example\.com/);
  assert.match(pdf, /Professional Summary[\s\S]*Core Skills[\s\S]*Experience[\s\S]*Education/);
  assert.doesNotMatch(pdf, /Projects|Certifications|Uploaded resume project section|Uploaded Certification|Aligned resume narrative|Extra Uploaded Employer/);
});

test("resume exports normalize legacy uploaded shapes before rendering", () => {
  const legacyContent = {
    fullName: "Legacy Candidate",
    targetTitle: "IT Audit Manager",
    summary: "Legacy imported summary from a differently formatted resume.",
    skills: ["IT Audit", "Internal Audit", "External Audit"],
    phone: "555-0101",
    email: "legacy@example.com",
    workExperience: [{
      company: "Legacy Employer",
      title: "IT Auditor",
      start_date: "2020",
      is_current: true,
      responsibilities: ["Tested IT controls and documented remediation actions."],
      achievements: ["Aligned resume narrative to this job posting.", "Coordinated audit evidence with process owners."],
      tools_used: ["Excel"]
    }, {
      company: "Second Imported Employer",
      title: "Senior Auditor",
      dates: "2018 - 2020",
      bullets: ["Reviewed access management and change control evidence."]
    }, {
      company: "Third Imported Employer",
      title: "Older Role",
      dates: "2016 - 2018",
      bullets: ["This third role should not appear in one-page output."]
    }],
    projects: [{ project_name: "Legacy Project", description: "Should not render." }],
    education: [{ school: "Legacy University", degree: "Bachelor of Engineering", field: "Information Technology", graduation_date: "2019" }],
    certifications: [{ name: "Legacy Certification" }]
  } as unknown as ResumeContent;

  const lines = resumeToLines(legacyContent).join("\n");
  assert.match(lines, /Legacy Candidate[\s\S]*IT Audit Manager[\s\S]*555-0101 - legacy@example\.com/);
  assert.match(lines, /PROFESSIONAL SUMMARY[\s\S]*CORE SKILLS[\s\S]*WORK EXPERIENCE[\s\S]*EDUCATION/);
  assert.doesNotMatch(lines, /PROJECTS|CERTIFICATIONS|Legacy Project|Legacy Certification|Aligned resume narrative|Third Imported Employer/);
  assert.doesNotThrow(() => renderResumePdfBuffer(legacyContent));
  assert.doesNotThrow(() => renderResumeWordBuffer(legacyContent));
});

test("resume fallback ignores CareerPilot placeholder job-description words", async () => {
  process.env.OPENAI_API_KEY = "";

  const resume = await generateTailoredResume(
    {
      user: { full_name: "Siddhant Singh", email: "sid@example.com" },
      profile: {
        desired_title: "IT Audit Manager",
        current_title: "Manager, Technology Risk",
        profession: "Information Security & IT Audit",
        years_of_experience: 6,
        summary: "Information Security and IT Audit professional with Big 4 SOX, ITGC, and technology risk experience."
      },
      skills: [{ name: "IT Audit" }, { name: "Internal Audit" }, { name: "External Audit" }, { name: "SOX" }, { name: "ITGC" }],
      workExperience: [{
        company_name: "PwC",
        job_title: "Manager, Technology Risk",
        location: "Singapore",
        start_date: "Sep 2024",
        is_current: true,
        responsibilities: ["Lead IT general controls and security-focused audits over access, change, and operations."],
        achievements: ["Built remediation dashboards that improved audit cycle time by 25%."],
        tools_used: ["SAP GRC", "Power BI"],
        industry: "Technology Risk"
      }],
      projects: [],
      education: [{ school_name: "University of Mumbai", degree: "Bachelor of Engineering", field_of_study: "Information Technology", end_date: "2019" }],
      certifications: []
    },
    {
      job_title: "Manager (IT Audit)",
      description: "Manager (IT Audit) role at DSO National Laboratories. Open the source page to review the complete job description before selecting.",
      requirements: ["IT Audit", "Internal Audit", "External Audit"],
      preferred_qualifications: ["Financial services Consulting Technology"]
    }
  );

  const generatedText = [
    resume.professionalSummary,
    ...resume.coreSkills,
    ...resume.workExperience.flatMap((experience) => experience.bullets)
  ].join("\n");

  assert.equal(resume.format.templateKey, CAREERPILOT_RESUME_TEMPLATE_KEY);
  assert.doesNotMatch(generatedText, /\b(open|source|page|complete|description|before|selecting)\b/i);
  assert.doesNotMatch(generatedText, /Financial services Consulting Technology/i);
  assert.doesNotMatch(generatedText, /Aligned resume narrative|Mapped verified background/i);
  assert.doesNotMatch([...resume.ats.matchedKeywords, ...resume.ats.addedKeywords].join("\n"), /Financial services Consulting Technology/i);
  assert.match(generatedText, /IT Audit/i);
});
