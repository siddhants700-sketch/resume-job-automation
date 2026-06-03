import { type PdfTextRun, renderPdf, wrapText } from "@/lib/pdf";
import type { ResumeContent } from "@/lib/resume";
import { escapeHtml } from "@/lib/text";

export type CoverLetterContent = {
  contact: {
    name: string;
    location?: string | null;
    phone?: string | null;
    email: string;
    linkedin_url?: string | null;
  };
  date: string;
  recipient: {
    name: string;
    company: string;
    teamOrRole: string;
    location?: string | null;
  };
  greeting: string;
  paragraphs: string[];
  closing: string;
  signature: string;
  format: {
    generationMode: "openai" | "deterministic_fallback";
    warning?: string;
  };
};

type CoverLetterJob = {
  company_name: string;
  job_title: string;
  location?: string | null;
  description: string;
  requirements: string[];
  preferred_qualifications?: string[];
};

function todayLong() {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(new Date());
}

function firstSentence(value: string) {
  return value.split(/(?<=\.)\s+/)[0] || value;
}

function deterministicCoverLetter(resume: ResumeContent, job: CoverLetterJob, warning?: string): CoverLetterContent {
  const firstRole = resume.workExperience[0];
  const secondRole = resume.workExperience[1];
  const skills = resume.coreSkills.slice(0, 8).join(", ");
  const jobKeywords = [...job.requirements, ...(job.preferred_qualifications ?? [])].slice(0, 6).join(", ");

  return {
    contact: {
      name: resume.contact.name,
      location: resume.contact.location,
      phone: resume.contact.phone,
      email: resume.contact.email,
      linkedin_url: resume.contact.linkedin_url
    },
    date: todayLong(),
    recipient: {
      name: "Hiring Manager",
      company: job.company_name,
      teamOrRole: job.job_title,
      location: job.location
    },
    greeting: "Dear Hiring Manager,",
    paragraphs: [
      `I am writing to express my interest in the ${job.job_title} role at ${job.company_name}. ${firstSentence(resume.professionalSummary)} This background aligns closely with your need for a candidate experienced in ${jobKeywords || "the role's core requirements"}.`,
      firstRole
        ? `In my most recent role as ${firstRole.job_title} at ${firstRole.company_name}, I ${firstRole.bullets[0]?.replace(/^[\s\-•]+/, "").replace(/\.$/, "") || "delivered work aligned to stakeholder needs"}. I also bring hands-on experience across ${skills || "cross-functional delivery, analysis, controls and reporting"}, which I would apply directly to the priorities described in the job posting.`
        : `My resume highlights experience across ${skills || "the skills requested in the posting"}, and I would bring that foundation to the role's day-to-day responsibilities.`,
      secondRole
        ? `Previously, at ${secondRole.company_name}, I ${secondRole.bullets[0]?.replace(/^[\s\-•]+/, "").replace(/\.$/, "") || "supported complex delivery across teams"}. Those experiences strengthened my ability to work with stakeholders, document risks and decisions clearly, and convert requirements into practical outcomes.`
        : `Across my experience, I have focused on translating requirements into practical outcomes, communicating clearly with stakeholders, and producing work that can be reviewed and trusted.`,
      `I would welcome the chance to discuss how my background can support ${job.company_name}'s ${job.job_title} needs. Thank you for your time and consideration.`
    ],
    closing: "Sincerely,",
    signature: resume.contact.name,
    format: {
      generationMode: "deterministic_fallback",
      warning
    }
  };
}

function parseOpenAIText(data: unknown) {
  if (typeof data !== "object" || !data) return "";
  const record = data as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.output)) return "";

  return record.output
    .flatMap((item) => {
      if (typeof item !== "object" || !item) return [];
      const content = (item as { content?: unknown }).content;
      return Array.isArray(content) ? content : [];
    })
    .map((item) => {
      if (typeof item !== "object" || !item) return "";
      const text = (item as { text?: unknown }).text;
      return typeof text === "string" ? text : "";
    })
    .join("");
}

function normalizeCoverLetter(candidate: unknown, fallback: CoverLetterContent): CoverLetterContent {
  if (typeof candidate !== "object" || !candidate) return fallback;
  const value = candidate as Partial<CoverLetterContent>;
  const paragraphs = Array.isArray(value.paragraphs)
    ? value.paragraphs.filter((paragraph): paragraph is string => typeof paragraph === "string" && paragraph.trim().length > 20).slice(0, 4)
    : fallback.paragraphs;

  return {
    ...fallback,
    recipient: {
      ...fallback.recipient,
      ...(typeof value.recipient === "object" && value.recipient ? value.recipient : {})
    },
    greeting: typeof value.greeting === "string" && value.greeting.trim() ? value.greeting.trim() : fallback.greeting,
    paragraphs: paragraphs.length ? paragraphs : fallback.paragraphs,
    closing: typeof value.closing === "string" && value.closing.trim() ? value.closing.trim() : fallback.closing,
    signature: fallback.signature,
    format: { generationMode: "openai" }
  };
}

async function generateWithOpenAI(resume: ResumeContent, job: CoverLetterJob, fallback: CoverLetterContent) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return fallback;

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content:
            "Generate a concise, truthful cover letter as JSON only. Use only facts present in the provided resume and job. Do not invent employers, credentials, dates, achievements, locations, or personal details."
        },
        {
          role: "user",
          content: JSON.stringify({
            strictFormatReference:
              "Follow this cover letter structure exactly: sender location, phone, email, LinkedIn; date; Hiring Manager; company; role/team; location; Dear Hiring Manager; 4 focused paragraphs; Sincerely; signature.",
            resume,
            job,
            expectedShape: {
              recipient: { name: "Hiring Manager", company: "string", teamOrRole: "string", location: "string" },
              greeting: "Dear Hiring Manager,",
              paragraphs: ["string", "string", "string", "string"],
              closing: "Sincerely,"
            }
          })
        }
      ],
      text: { format: { type: "json_object" } },
      temperature: 0.25
    })
  });

  if (!response.ok) {
    await response.text().catch(() => "");
    throw new Error(`OpenAI cover letter generation failed with status ${response.status}.`);
  }

  const text = parseOpenAIText(await response.json());
  if (!text) throw new Error("OpenAI cover letter generation returned no text.");
  return normalizeCoverLetter(JSON.parse(text), fallback);
}

export async function generateCoverLetter(resume: ResumeContent, job: CoverLetterJob): Promise<CoverLetterContent> {
  const fallback = deterministicCoverLetter(resume, job);

  try {
    return await generateWithOpenAI(resume, job, fallback);
  } catch (error) {
    console.error("cover_letter.openai.failed", error);
    return deterministicCoverLetter(resume, job, "AI generation failed, so CareerPilot used the deterministic fallback.");
  }
}

export function renderCoverLetterPdfBuffer(content: CoverLetterContent) {
  const runs: PdfTextRun[] = [];
  let y = 744;
  const x = 72;
  const width = 468;
  const line = (text: string, options: Omit<PdfTextRun, "text" | "x" | "y"> & { gap?: number } = {}) => {
    runs.push({ text, x, y, size: options.size, bold: options.bold });
    y -= options.gap ?? 14;
  };
  const paragraph = (text: string) => {
    for (const wrapped of wrapText(text, width, 10.2)) line(wrapped, { size: 10.2, gap: 13 });
    y -= 10;
  };

  [content.contact.location, content.contact.phone, content.contact.email, content.contact.linkedin_url].filter(Boolean).forEach((item) => line(String(item), { size: 10.2, gap: 13 }));
  y -= 10;
  line(content.date, { size: 10.2, gap: 22 });
  line(content.recipient.name, { size: 10.2, gap: 13 });
  line(content.recipient.company, { size: 10.2, gap: 13 });
  line(content.recipient.teamOrRole, { size: 10.2, gap: 13 });
  if (content.recipient.location) line(content.recipient.location, { size: 10.2, gap: 22 });
  else y -= 9;
  line(content.greeting, { size: 10.2, gap: 20 });
  content.paragraphs.slice(0, 4).forEach(paragraph);
  line(content.closing, { size: 10.2, gap: 24 });
  line(content.signature, { size: 10.2, gap: 13 });

  return renderPdf([runs]);
}

export function renderCoverLetterWordBuffer(content: CoverLetterContent) {
  const senderLines = [content.contact.location, content.contact.phone, content.contact.email, content.contact.linkedin_url].filter(Boolean).map(String);
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(content.signature)} Cover Letter</title>
  <style>
    @page { size: letter; margin: 0.75in; }
    body { font-family: "Times New Roman", serif; font-size: 11pt; color: #000; line-height: 1.32; }
    p { margin: 0 0 12px; }
    .block { margin-bottom: 18px; }
  </style>
</head>
<body>
  <div class="block">${senderLines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}</div>
  <p>${escapeHtml(content.date)}</p>
  <div class="block">
    <p>${escapeHtml(content.recipient.name)}</p>
    <p>${escapeHtml(content.recipient.company)}</p>
    <p>${escapeHtml(content.recipient.teamOrRole)}</p>
    ${content.recipient.location ? `<p>${escapeHtml(content.recipient.location)}</p>` : ""}
  </div>
  <p>${escapeHtml(content.greeting)}</p>
  ${content.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
  <p>${escapeHtml(content.closing)}</p>
  <p>${escapeHtml(content.signature)}</p>
</body>
</html>`;

  return Buffer.from(html);
}
