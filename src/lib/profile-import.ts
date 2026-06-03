import { inflateRawSync, inflateSync } from "node:zlib";

export type ImportedExperience = {
  company_name: string;
  job_title: string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  responsibilities: string[];
  achievements: string[];
  tools_used: string[];
};

export type ImportedEducation = {
  school_name: string;
  degree: string;
  field_of_study?: string | null;
  end_date?: string | null;
};

export type ImportedCertification = {
  name: string;
  issuing_organization?: string | null;
  credential_url?: string | null;
};

export type ImportedProfile = {
  full_name?: string;
  phone?: string;
  location?: string;
  profession?: string;
  years_of_experience?: number;
  current_title?: string;
  desired_title?: string;
  summary?: string;
  linkedin_url?: string;
  portfolio_url?: string;
  github_url?: string;
  top_achievements?: string[];
};

export type ImportedResumeProfile = {
  profile: ImportedProfile;
  skills: string[];
  workExperience: ImportedExperience[];
  education: ImportedEducation[];
  certifications: ImportedCertification[];
  warnings: string[];
  importMode: "openai";
};

const sectionHeaders = [
  "professional summary",
  "summary",
  "profile",
  "skills",
  "core skills",
  "technical skills",
  "experience",
  "work experience",
  "professional experience",
  "employment history",
  "education",
  "certifications",
  "licenses",
  "projects"
];

const monthPattern = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const dateRangeRegex = new RegExp(`((?:${monthPattern}\\s+)?\\d{4})\\s*(?:-|--|to|through|until)\\s*((?:${monthPattern}\\s+)?\\d{4}|Present|Current)`, "i");
const yearRegex = /\b(19[5-9]\d|20[0-3]\d)\b/;

function unique(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function cleanText(text: string) {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[•●▪]/g, "\n- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function linesFromText(text: string) {
  return cleanText(text)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function normalizeUrl(value: string | undefined) {
  if (!value) return undefined;
  const trimmed = value.trim().replace(/[),.;]+$/, "");
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^www\./i, "www.")}`;
  try {
    const url = new URL(candidate);
    return `${url.protocol}//${url.hostname}${url.pathname}${url.search}`.replace(/\/$/, "");
  } catch {
    return undefined;
  }
}

function isLinkedInUrl(url: string | undefined) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return /(^|\.)linkedin\.com$/i.test(parsed.hostname) && /^\/in\/[^/]+/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isGithubUrl(url: string | undefined) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return /(^|\.)github\.com$/i.test(parsed.hostname) && parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

function isLikelyHeader(line: string) {
  const normalized = line.toLowerCase().replace(/[:\-]+$/, "").trim();
  return sectionHeaders.includes(normalized);
}

function getSection(lines: string[], headers: string[]) {
  const normalizedHeaders = headers.map((header) => header.toLowerCase());
  const start = lines.findIndex((line) => normalizedHeaders.includes(line.toLowerCase().replace(/[:\-]+$/, "").trim()));
  if (start < 0) return [];
  const output: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (isLikelyHeader(line)) break;
    output.push(line);
  }
  return output;
}

function splitList(lines: string[]) {
  return unique(
    lines
      .join(", ")
      .split(/\s*(?:,|;|\||\/|\n)\s*/)
      .map((item) => item.replace(/^[-*]\s*/, "").trim())
      .filter((item) => item.length >= 2 && item.length <= 60 && !dateRangeRegex.test(item))
  ).slice(0, 40);
}

function cleanBullet(line: string) {
  return line.replace(/^[-*]\s*/, "").trim();
}

function extractDateRange(line: string) {
  const match = line.match(dateRangeRegex);
  if (!match) return null;
  return {
    full: match[0],
    start_date: match[1],
    end_date: /present|current/i.test(match[2]) ? null : match[2],
    is_current: /present|current/i.test(match[2])
  };
}

function parseExperience(lines: string[], skills: string[]) {
  const experienceLines = getSection(lines, ["experience", "work experience", "professional experience", "employment history"]);
  const experiences: ImportedExperience[] = [];
  let current: ImportedExperience | null = null;
  let previousLine = "";

  for (const line of experienceLines) {
    const isBullet = /^[-*]\s+/.test(line);
    const dateRange = extractDateRange(line);

    if (dateRange) {
      if (current?.company_name && current.job_title) experiences.push(current);
      const beforeDate = line.replace(dateRange.full, "").replace(/[|,;:-]+$/, "").trim();
      const parts = beforeDate.split(/\s+\|\s+|\s+-\s+|,\s+/).map((part) => part.trim()).filter(Boolean);
      const fallbackParts = previousLine.split(/\s+\|\s+|\s+-\s+|,\s+/).map((part) => part.trim()).filter(Boolean);
      const title = parts.find((part) => /(manager|analyst|engineer|consultant|director|specialist|associate|lead|auditor|developer|architect|administrator)/i.test(part));
      current = {
        company_name: parts.find((part) => part !== title) ?? fallbackParts[0] ?? "Imported company",
        job_title: title ?? fallbackParts.find((part) => /(manager|analyst|engineer|consultant|director|specialist|associate|lead|auditor|developer|architect|administrator)/i.test(part)) ?? "Imported role",
        start_date: dateRange.start_date,
        end_date: dateRange.end_date,
        is_current: dateRange.is_current,
        responsibilities: [],
        achievements: [],
        tools_used: []
      };
      previousLine = line;
      continue;
    }

    if (isBullet && current) {
      const bullet = cleanBullet(line);
      if (/\d|%|\$|reduced|improved|increased|saved|led|managed|launched|built|implemented/i.test(bullet)) current.achievements.push(bullet);
      else current.responsibilities.push(bullet);
      current.tools_used = skills.filter((skill) => new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(bullet)).slice(0, 12);
      continue;
    }

    previousLine = line;
  }

  if (current?.company_name && current.job_title) experiences.push(current);
  return experiences.slice(0, 4);
}

function parseEducation(lines: string[]) {
  const educationLines = getSection(lines, ["education"]);
  if (!educationLines.length) return [];
  const degreeLine = educationLines.find((line) => /\b(MBA|B\.?S\.?|M\.?S\.?|B\.?A\.?|M\.?A\.?|Bachelor|Master|Doctor|PhD|Diploma|Certificate)\b/i.test(line));
  const schoolLine = educationLines.find((line) => /\b(University|College|School|Institute|IIT|IIM)\b/i.test(line));
  if (!degreeLine && !schoolLine) return [];
  return [
    {
      school_name: schoolLine ?? "Imported school",
      degree: degreeLine ?? "Imported degree",
      end_date: educationLines.find((line) => yearRegex.test(line))?.match(yearRegex)?.[0]
    }
  ];
}

function parseCertifications(lines: string[]) {
  return getSection(lines, ["certifications", "licenses"])
    .filter((line) => !/^[-*]?\s*$/.test(line))
    .map((line) => cleanBullet(line))
    .filter((line) => line.length > 2 && line.length < 120)
    .slice(0, 8)
    .map((name) => ({ name }));
}

function parseProfile(text: string): ImportedResumeProfile {
  const lines = linesFromText(text);
  const joined = lines.join("\n");
  const warnings: string[] = [];
  const email = joined.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const phone = joined.match(/(?:\+?\d[\s().-]*){10,16}/)?.[0]?.trim();
  const years = joined.match(/(\d{1,2})\+?\s*(?:years|yrs)\b/i)?.[1];
  const urls = unique(Array.from(joined.matchAll(/(?:https?:\/\/|www\.)[^\s)]+|(?:linkedin\.com|github\.com)\/[^\s)]+/gi)).map((match) => normalizeUrl(match[0])).filter(Boolean) as string[]);
  const linkedin = urls.find(isLinkedInUrl);
  const github = urls.find(isGithubUrl);
  const portfolio = urls.find((url) => url !== linkedin && url !== github);
  const nameLine = lines.find((line) => {
    if (line.includes("@") || /\d{4}/.test(line) || /linkedin|github|portfolio/i.test(line) || isLikelyHeader(line)) return false;
    const words = line.split(/\s+/);
    return words.length >= 2 && words.length <= 5 && words.every((word) => /^[A-Za-z.'-]+$/.test(word));
  });
  const titleLine = lines.find((line) => {
    if (line === nameLine || isLikelyHeader(line) || line.includes("@") || /linkedin|github|https?:\/\//i.test(line)) return false;
    return /(manager|analyst|engineer|consultant|director|specialist|associate|lead|auditor|developer|architect|administrator|risk|security|finance|product|project)/i.test(line);
  });
  const locationLine = lines.find((line) => /^[A-Z][A-Za-z .'-]+,\s*(?:[A-Z]{2}|[A-Za-z .'-]+)$/.test(line));
  const summaryLines = getSection(lines, ["professional summary", "summary", "profile"]);
  const summary = summaryLines.length ? summaryLines.slice(0, 4).join(" ") : undefined;
  const skills = splitList(getSection(lines, ["skills", "core skills", "technical skills"]));
  const topAchievements = unique(lines.filter((line) => /^[-*]\s+/.test(line)).map(cleanBullet).filter((line) => /\d|%|\$|reduced|improved|increased|saved|led|managed|launched|built|implemented/i.test(line))).slice(0, 8);

  if (!linkedin && /linkedin/i.test(joined)) warnings.push("Found LinkedIn text but not a valid LinkedIn profile URL. Paste the full profile link if needed.");
  if (!skills.length) warnings.push("Could not confidently identify a Skills section. You can still add skills manually.");

  return {
    profile: {
      full_name: nameLine,
      phone,
      location: locationLine,
      profession: titleLine,
      current_title: titleLine,
      desired_title: titleLine,
      years_of_experience: years ? Number(years) : undefined,
      summary,
      linkedin_url: linkedin,
      github_url: github,
      portfolio_url: portfolio,
      top_achievements: topAchievements
    },
    skills,
    workExperience: parseExperience(lines, skills),
    education: parseEducation(lines),
    certifications: parseCertifications(lines),
    warnings,
    importMode: "openai"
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

function stringArray(value: unknown, limit = 40) {
  if (!Array.isArray(value)) return [];
  return unique(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)).slice(0, limit);
}

function cleanOptionalText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalizeImportedProfile(value: unknown, fallbackText: string): ImportedResumeProfile {
  const fallback = parseProfile(fallbackText);
  const record = typeof value === "object" && value ? (value as Record<string, unknown>) : {};
  const profile = typeof record.profile === "object" && record.profile ? (record.profile as Record<string, unknown>) : {};
  const importedProfile: ImportedProfile = {
    full_name: cleanOptionalText(profile.full_name) ?? fallback.profile.full_name,
    phone: cleanOptionalText(profile.phone) ?? fallback.profile.phone,
    location: cleanOptionalText(profile.location) ?? fallback.profile.location,
    profession: cleanOptionalText(profile.profession) ?? fallback.profile.profession,
    years_of_experience:
      typeof profile.years_of_experience === "number" && Number.isFinite(profile.years_of_experience)
        ? Math.max(0, Math.min(60, Math.round(profile.years_of_experience)))
        : fallback.profile.years_of_experience,
    current_title: cleanOptionalText(profile.current_title) ?? fallback.profile.current_title,
    desired_title: cleanOptionalText(profile.desired_title) ?? fallback.profile.desired_title,
    summary: cleanOptionalText(profile.summary) ?? fallback.profile.summary,
    linkedin_url: isLinkedInUrl(normalizeUrl(cleanOptionalText(profile.linkedin_url))) ? normalizeUrl(cleanOptionalText(profile.linkedin_url)) : fallback.profile.linkedin_url,
    github_url: isGithubUrl(normalizeUrl(cleanOptionalText(profile.github_url))) ? normalizeUrl(cleanOptionalText(profile.github_url)) : fallback.profile.github_url,
    portfolio_url: normalizeUrl(cleanOptionalText(profile.portfolio_url)) ?? fallback.profile.portfolio_url,
    top_achievements: stringArray(profile.top_achievements, 10).length ? stringArray(profile.top_achievements, 10) : fallback.profile.top_achievements
  };

  const workExperience = Array.isArray(record.workExperience)
    ? record.workExperience
        .filter((item): item is Record<string, unknown> => typeof item === "object" && Boolean(item))
        .map((item) => ({
          company_name: cleanOptionalText(item.company_name) ?? "",
          job_title: cleanOptionalText(item.job_title) ?? "",
          location: cleanOptionalText(item.location) ?? null,
          start_date: cleanOptionalText(item.start_date) ?? null,
          end_date: cleanOptionalText(item.end_date) ?? null,
          is_current: Boolean(item.is_current),
          responsibilities: stringArray(item.responsibilities, 8),
          achievements: stringArray(item.achievements, 8),
          tools_used: stringArray(item.tools_used, 16)
        }))
        .filter((item) => item.company_name && item.job_title)
        .slice(0, 8)
    : fallback.workExperience;

  const education = Array.isArray(record.education)
    ? record.education
        .filter((item): item is Record<string, unknown> => typeof item === "object" && Boolean(item))
        .map((item) => ({
          school_name: cleanOptionalText(item.school_name) ?? "",
          degree: cleanOptionalText(item.degree) ?? "",
          field_of_study: cleanOptionalText(item.field_of_study) ?? null,
          end_date: cleanOptionalText(item.end_date) ?? null
        }))
        .filter((item) => item.school_name && item.degree)
        .slice(0, 6)
    : fallback.education;

  const certifications = Array.isArray(record.certifications)
    ? record.certifications
        .filter((item): item is Record<string, unknown> => typeof item === "object" && Boolean(item))
        .map((item) => ({
          name: cleanOptionalText(item.name) ?? "",
          issuing_organization: cleanOptionalText(item.issuing_organization) ?? null,
          credential_url: normalizeUrl(cleanOptionalText(item.credential_url)) ?? null
        }))
        .filter((item) => item.name)
        .slice(0, 12)
    : fallback.certifications;

  return {
    profile: importedProfile,
    skills: stringArray(record.skills, 60).length ? stringArray(record.skills, 60) : fallback.skills,
    workExperience,
    education,
    certifications,
    warnings: stringArray(record.warnings, 8),
    importMode: "openai"
  };
}

function fileDataUrl(file: File, buffer: Buffer) {
  const mimeType = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "text/plain");
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

async function importWithOpenAI(file: File, buffer: Buffer, extractedText: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("AI resume import is not configured. Add OPENAI_API_KEY in Vercel.");

  const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type.toLowerCase().includes("pdf");
  const content = isPdf
    ? [
        {
          type: "input_file",
          filename: file.name || "resume.pdf",
          file_data: fileDataUrl(file, buffer)
        },
        {
          type: "input_text",
          text: "Parse this resume into the requested JSON schema. Use the PDF pages directly. Do not use the noisy local text extraction if it conflicts with the visual document."
        }
      ]
    : [
        {
          type: "input_text",
          text: `Parse this resume text into the requested JSON schema.\n\n${extractedText.slice(0, 70000)}`
        }
      ];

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
            "You are CareerPilot's resume profile parser. Extract truthful profile data from the uploaded resume only. Return JSON only. Do not invent employers, dates, degrees, certifications, metrics, URLs, or contact details. If a value is missing, omit it or return an empty array. Use concise resume-ready wording."
        },
        {
          role: "user",
          content: [
            ...content,
            {
              type: "input_text",
              text: JSON.stringify({
                schema: {
                  profile: {
                    full_name: "string",
                    phone: "string",
                    location: "string",
                    profession: "string",
                    years_of_experience: "number",
                    current_title: "string",
                    desired_title: "string",
                    summary: "3-5 sentence first-person-free professional summary",
                    linkedin_url: "full LinkedIn URL only",
                    github_url: "full GitHub URL only",
                    portfolio_url: "full URL only",
                    top_achievements: ["measurable achievement strings"]
                  },
                  skills: ["short skill/tool/domain strings"],
                  workExperience: [
                    {
                      company_name: "string",
                      job_title: "string",
                      location: "string",
                      start_date: "string as written",
                      end_date: "string as written or null",
                      is_current: "boolean",
                      responsibilities: ["truthful responsibility bullets"],
                      achievements: ["truthful achievement bullets with metrics where present"],
                      tools_used: ["tools/platforms mentioned for this role"]
                    }
                  ],
                  education: [{ school_name: "string", degree: "string", field_of_study: "string", end_date: "string" }],
                  certifications: [{ name: "string", issuing_organization: "string", credential_url: "string" }],
                  warnings: ["only important parsing uncertainties"]
                }
              })
            }
          ]
        }
      ],
      text: { format: { type: "json_object" } },
      temperature: 0.1
    })
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("profile_import.openai.failed", { status: response.status, detail: detail.slice(0, 500) });
    throw new Error("AI resume import failed. Check OPENAI_API_KEY and OPENAI_MODEL.");
  }

  const text = parseOpenAIText(await response.json());
  if (!text) throw new Error("AI resume import returned no structured data.");
  return normalizeImportedProfile(JSON.parse(text), extractedText);
}

function decodePdfString(value: string) {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .replace(/\\t/g, " ")
    .replace(/\\([()\\])/g, "$1")
    .replace(/\\\d{1,3}/g, " ")
    .trim();
}

function extractPdfText(buffer: Buffer) {
  const source = buffer.toString("latin1");
  const chunks = [source];
  const streamRegex = /<<[\s\S]{0,1600}?>>\s*stream\r?\n?([\s\S]*?)\r?\n?endstream/g;
  let streamMatch: RegExpExecArray | null;
  while ((streamMatch = streamRegex.exec(source))) {
    const dictionary = streamMatch[0].slice(0, streamMatch[0].indexOf("stream"));
    const compressed = Buffer.from(streamMatch[1], "latin1");
    if (/FlateDecode/i.test(dictionary)) {
      try {
        chunks.push(inflateSync(compressed).toString("latin1"));
      } catch {
        // Ignore streams the built-in inflater cannot decode.
      }
    }
  }
  const operatorText = chunks
    .join("\n")
    .match(/\((?:\\.|[^\\()])*\)\s*(?:Tj|'|"|TJ)/g)
    ?.map((item) => decodePdfString(item.replace(/\)\s*(?:Tj|'|"|TJ).*$/s, "").replace(/^\(/, "")))
    .join("\n");
  return cleanText(operatorText || chunks.join("\n").replace(/[^\x09\x0a\x0d\x20-\x7e]/g, " "));
}

function findEocd(buffer: Buffer) {
  for (let index = buffer.length - 22; index >= Math.max(0, buffer.length - 66000); index -= 1) {
    if (buffer.readUInt32LE(index) === 0x06054b50) return index;
  }
  return -1;
}

function readZipEntry(buffer: Buffer, name: string) {
  const eocd = findEocd(buffer);
  if (eocd < 0) return null;
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let index = 0; index < totalEntries; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) return null;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileName = buffer.toString("utf8", offset + 46, offset + 46 + fileNameLength);
    if (fileName === name) {
      const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return compressed;
      if (method === 8) return inflateRawSync(compressed);
      return null;
    }
    offset += 46 + fileNameLength + extraLength + commentLength;
  }
  return null;
}

function extractDocxText(buffer: Buffer) {
  const documentXml = readZipEntry(buffer, "word/document.xml");
  if (!documentXml) return "";
  return cleanText(
    decodeXmlEntities(
      documentXml
        .toString("utf8")
        .replace(/<w:tab\s*\/>/g, " ")
        .replace(/<w:br\s*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
    )
  );
}

export async function importResumeProfile(file: File): Promise<ImportedResumeProfile> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  let text = "";

  if (buffer.length > 7 * 1024 * 1024) throw new Error("Upload a resume under 7 MB.");
  if (name.endsWith(".docx") || type.includes("wordprocessingml")) text = extractDocxText(buffer);
  else if (name.endsWith(".pdf") || type.includes("pdf")) text = extractPdfText(buffer);
  else if (name.endsWith(".txt") || name.endsWith(".rtf") || type.startsWith("text/")) text = cleanText(buffer.toString("utf8"));
  else throw new Error("Upload a PDF, DOCX, TXT, or RTF resume.");

  if (!text || text.length < 80) text = file.name;

  return importWithOpenAI(file, buffer, text);
}
