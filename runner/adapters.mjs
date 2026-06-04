import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const confirmationPattern = /thank you|application submitted|application received|received your application|successfully submitted|your application has been sent|we'll be in touch|we will be in touch/i;
const validationPattern = /required|can't be blank|cannot be blank|must be filled|please fill|please complete|invalid|missing/i;
const blockerPattern = /captcha|security check|verify|two[- ]?factor|one[- ]?time|sign in|log in|login|password|sso|single sign-on/i;
const sensitivePattern = /sponsor|authorization|authorized|visa|citizen|citizenship|disability|veteran|gender|race|ethnic|legal|terms|privacy|background check|criminal/i;

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function first(value) {
  const text = clean(value);
  return text.split(/\s+/)[0] || "";
}

function last(value) {
  const parts = clean(value).split(/\s+/).filter(Boolean);
  return parts.slice(1).join(" ");
}

function applicantValue(applicant, key) {
  if (!applicant) return "";
  if (key === "firstName") return applicant.firstName || first(applicant.fullName);
  if (key === "lastName") return applicant.lastName || last(applicant.fullName);
  return applicant[key] || "";
}

async function bodyText(page) {
  return page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
}

async function writeResumeTempFile(job) {
  if (!job.resume?.pdfBase64) return null;
  const safeName = clean(job.resume.fileName || `${job.company || "careerpilot"}-${job.title || "resume"}.pdf`)
    .replace(/[^a-z0-9_.-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const filePath = path.join(tmpdir(), `careerpilot-${randomUUID()}-${safeName || "resume.pdf"}`);
  await fs.writeFile(filePath, Buffer.from(job.resume.pdfBase64, "base64"));
  return filePath;
}

async function removeTempFile(filePath) {
  if (!filePath) return;
  await fs.unlink(filePath).catch(() => null);
}

async function fillFirst(page, selectors, value) {
  const text = clean(value);
  if (!text) return false;
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if (!(await locator.count().catch(() => 0))) continue;
    if (!(await locator.isVisible().catch(() => false))) continue;
    const current = await locator.inputValue().catch(() => "");
    if (current && clean(current)) return true;
    await locator.fill(text).catch(() => null);
    const next = await locator.inputValue().catch(() => "");
    if (clean(next)) return true;
  }
  return false;
}

async function fillTextByLabel(page, labelPattern, value) {
  const text = clean(value);
  if (!text) return false;
  const locator = page.getByLabel(labelPattern).first();
  if (!(await locator.count().catch(() => 0))) return false;
  if (!(await locator.isVisible().catch(() => false))) return false;
  await locator.fill(text).catch(() => null);
  return true;
}

async function uploadResume(page, resumePath) {
  if (!resumePath) return { uploaded: false, reason: "No generated resume file was provided to the runner." };
  const inputs = await page.locator("input[type='file']").elementHandles().catch(() => []);
  for (const input of inputs) {
    const meta = await input
      .evaluate((element) => {
        const id = element.id;
        const name = element.getAttribute("name") || "";
        const accept = element.getAttribute("accept") || "";
        const aria = element.getAttribute("aria-label") || "";
        const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent || "" : "";
        const parent = element.closest("label")?.textContent || "";
        return `${id} ${name} ${accept} ${aria} ${label} ${parent}`.toLowerCase();
      })
      .catch(() => "");
    if (!/resume|cv|file|upload|attach|pdf/.test(meta)) continue;
    await input.setInputFiles(resumePath).catch(() => null);
    const count = await input.evaluate((element) => element.files?.length || 0).catch(() => 0);
    if (count > 0) return { uploaded: true };
  }
  return { uploaded: false, reason: "Could not find a resume upload input on the form." };
}

async function clickApplyEntry(page) {
  const controls = [
    page.getByRole("link", { name: /apply|apply now|start application/i }).first(),
    page.getByRole("button", { name: /apply|apply now|start application/i }).first(),
    page.locator("a[href*='apply'], a[href*='application']").first()
  ];
  for (const control of controls) {
    if (!(await control.count().catch(() => 0))) continue;
    if (!(await control.isVisible().catch(() => false))) continue;
    await Promise.all([
      page.waitForLoadState("domcontentloaded", { timeout: 8000 }).catch(() => null),
      control.click({ timeout: 5000 }).catch(() => null)
    ]);
    await page.waitForTimeout(1000);
    return true;
  }
  return false;
}

async function fillCommonFields(page, applicant) {
  const filled = [];
  const fields = [
    {
      key: "firstName",
      label: "first name",
      selectors: ["#first_name", "input[name='first_name']", "input[name='firstName']", "input[autocomplete='given-name']"]
    },
    {
      key: "lastName",
      label: "last name",
      selectors: ["#last_name", "input[name='last_name']", "input[name='lastName']", "input[autocomplete='family-name']"]
    },
    {
      key: "fullName",
      label: "full name",
      selectors: ["#name", "input[name='name']", "input[name='full_name']", "input[name='fullName']", "input[autocomplete='name']"]
    },
    {
      key: "email",
      label: "email",
      selectors: ["#email", "input[name='email']", "input[type='email']", "input[autocomplete='email']"]
    },
    {
      key: "phone",
      label: "phone",
      selectors: ["#phone", "input[name='phone']", "input[name='phone_number']", "input[type='tel']", "input[autocomplete='tel']"]
    },
    {
      key: "location",
      label: "location",
      selectors: ["#location", "input[name='location']", "input[name='candidate_location']", "input[autocomplete='address-level2']"]
    },
    {
      key: "linkedinUrl",
      label: "linkedin",
      selectors: ["input[name*='linkedin' i]", "input[id*='linkedin' i]", "input[placeholder*='LinkedIn' i]"]
    },
    {
      key: "portfolioUrl",
      label: "portfolio",
      selectors: ["input[name*='portfolio' i]", "input[id*='portfolio' i]", "input[placeholder*='portfolio' i]", "input[name*='website' i]", "input[id*='website' i]"]
    }
  ];

  for (const field of fields) {
    const value = applicantValue(applicant, field.key);
    const ok = (await fillFirst(page, field.selectors, value)) || (await fillTextByLabel(page, new RegExp(field.label, "i"), value));
    if (ok) filled.push({ field: field.key, value: clean(value) });
  }
  return filled;
}

async function fillSelects(page) {
  const filled = [];
  const selects = await page.locator("select").elementHandles().catch(() => []);
  for (const select of selects) {
    const meta = await select
      .evaluate((element) => {
        const id = element.id;
        const name = element.getAttribute("name") || "";
        const aria = element.getAttribute("aria-label") || "";
        const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent || "" : "";
        const options = Array.from(element.options).map((option) => ({ value: option.value, text: option.textContent || "", disabled: option.disabled }));
        return { text: `${id} ${name} ${aria} ${label}`, value: element.value, required: element.required || element.getAttribute("aria-required") === "true", options };
      })
      .catch(() => null);
    if (!meta || meta.value) continue;
    if (sensitivePattern.test(meta.text)) continue;

    const option = meta.options.find((item) => item.value && !item.disabled && !/select|choose|prefer not|decline/i.test(item.text));
    if (!option) continue;
    await select.selectOption(option.value).catch(() => null);
    filled.push({ field: clean(meta.text).slice(0, 80), value: clean(option.text || option.value) });
  }
  return filled;
}

async function fillUnknownTextQuestions(page, fallbackValue) {
  const filled = [];
  const inputs = await page.locator("textarea, input:not([type]), input[type='text']").elementHandles().catch(() => []);
  for (const input of inputs) {
    const meta = await input
      .evaluate((element) => {
        const id = element.id;
        const name = element.getAttribute("name") || "";
        const placeholder = element.getAttribute("placeholder") || "";
        const aria = element.getAttribute("aria-label") || "";
        const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent || "" : "";
        return {
          text: `${id} ${name} ${placeholder} ${aria} ${label}`,
          value: element.value || "",
          visible: Boolean(element.offsetWidth || element.offsetHeight || element.getClientRects().length),
          required: element.required || element.getAttribute("aria-required") === "true"
        };
      })
      .catch(() => null);
    if (!meta || !meta.visible || clean(meta.value)) continue;
    if (!meta.required) continue;
    if (/first|last|name|email|phone|location|linkedin|portfolio|website|resume|cv/i.test(meta.text)) continue;
    if (sensitivePattern.test(meta.text)) continue;
    await input.fill(fallbackValue || "*").catch(() => null);
    filled.push({ field: clean(meta.text).slice(0, 80), value: fallbackValue || "*" });
  }
  return filled;
}

async function findBlockingRequiredFields(page) {
  const elements = await page.locator("input[required], textarea[required], select[required], [aria-required='true']").elementHandles().catch(() => []);
  const blockers = [];
  for (const element of elements) {
    const meta = await element
      .evaluate((item) => {
        const input = item;
        const id = input.id;
        const tag = input.tagName.toLowerCase();
        const type = input.getAttribute("type") || "";
        const name = input.getAttribute("name") || "";
        const placeholder = input.getAttribute("placeholder") || "";
        const aria = input.getAttribute("aria-label") || "";
        const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent || "" : "";
        const checked = "checked" in input ? input.checked : false;
        const files = "files" in input ? input.files?.length || 0 : 0;
        const value = "value" in input ? input.value || "" : "";
        const visible = Boolean(input.offsetWidth || input.offsetHeight || input.getClientRects().length);
        return { tag, type, text: `${id} ${name} ${placeholder} ${aria} ${label}`, checked, files, value, visible };
      })
      .catch(() => null);
    if (!meta?.visible) continue;
    if ((meta.type === "checkbox" || meta.type === "radio") && !meta.checked) {
      blockers.push(clean(meta.text) || "required checkbox/radio");
      continue;
    }
    if (meta.type === "file" && !meta.files) {
      blockers.push(clean(meta.text) || "required file upload");
      continue;
    }
    if (meta.tag === "select" && !meta.value) {
      blockers.push(clean(meta.text) || "required select");
      continue;
    }
    if (meta.type !== "checkbox" && meta.type !== "radio" && meta.type !== "file" && !clean(meta.value)) {
      blockers.push(clean(meta.text) || "required input");
    }
  }

  return blockers.filter((item) => item && sensitivePattern.test(item) ? true : item).slice(0, 10);
}

async function submitAndVerify(page) {
  const submitters = [
    page.getByRole("button", { name: /submit application|submit|send application|apply/i }).last(),
    page.locator("input[type='submit']").last(),
    page.locator("button[type='submit']").last()
  ];

  for (const submitter of submitters) {
    if (!(await submitter.count().catch(() => 0))) continue;
    if (!(await submitter.isVisible().catch(() => false))) continue;
    await Promise.all([
      page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => null),
      submitter.click({ timeout: 7000 }).catch(() => null)
    ]);
    await page.waitForTimeout(2200);
    const text = await bodyText(page);
    if (confirmationPattern.test(text)) {
      return {
        submitted: true,
        confirmationText: clean(text).slice(0, 500),
        reachedUrl: page.url()
      };
    }
    if (validationPattern.test(text)) {
      return {
        submitted: false,
        reason: "The portal showed validation errors after submit.",
        textSnippet: clean(text).slice(0, 900),
        reachedUrl: page.url()
      };
    }
    return {
      submitted: false,
      reason: "CareerPilot clicked submit but could not verify a confirmation screen.",
      textSnippet: clean(text).slice(0, 900),
      reachedUrl: page.url()
    };
  }

  return { submitted: false, reason: "No visible submit button was found.", reachedUrl: page.url() };
}

async function runStructuredFormAdapter(page, job, portal) {
  const resumePath = await writeResumeTempFile(job);
  try {
    const beforeText = await bodyText(page);
    if (blockerPattern.test(beforeText)) {
      return {
        status: "needs_user_info",
        message: "The portal needs login, verification, CAPTCHA, or another user-controlled step before CareerPilot can submit.",
        evidence: { portal, reachedUrl: page.url(), textSnippet: clean(beforeText).slice(0, 900) }
      };
    }

    await clickApplyEntry(page);
    const textAfterEntry = await bodyText(page);
    if (blockerPattern.test(textAfterEntry)) {
      return {
        status: "needs_user_info",
        message: "The portal needs login, verification, CAPTCHA, or another user-controlled step before CareerPilot can submit.",
        evidence: { portal, reachedUrl: page.url(), textSnippet: clean(textAfterEntry).slice(0, 900) }
      };
    }

    const filledFields = [
      ...(await fillCommonFields(page, job.applicant)),
      ...(await fillSelects(page)),
      ...(await fillUnknownTextQuestions(page, job.unknownQuestionFallback || "*"))
    ];
    const resumeUpload = await uploadResume(page, resumePath);
    if (resumeUpload.uploaded) filledFields.push({ field: "resume", value: job.resume?.fileName || "generated resume PDF" });

    const blockers = await findBlockingRequiredFields(page);
    if (blockers.length) {
      return {
        status: "needs_user_info",
        message: `CareerPilot filled what it could, but ${blockers.length} required field${blockers.length === 1 ? "" : "s"} still need user input.`,
        evidence: { portal, reachedUrl: page.url(), blockers, filledFields, resumeUpload }
      };
    }

    if (!resumeUpload.uploaded) {
      return {
        status: "needs_user_info",
        message: resumeUpload.reason || "CareerPilot could not attach the generated resume.",
        evidence: { portal, reachedUrl: page.url(), filledFields, resumeUpload }
      };
    }

    if (process.env.RUNNER_SUBMIT_APPLICATIONS === "false") {
      return {
        status: "needs_user_info",
        message: "Runner filled the form but RUNNER_SUBMIT_APPLICATIONS=false, so final submit was not clicked.",
        evidence: { portal, reachedUrl: page.url(), filledFields, resumeUpload }
      };
    }

    const submitResult = await submitAndVerify(page);
    if (submitResult.submitted) {
      return {
        status: "submitted",
        message: "CareerPilot submitted the application and verified a portal confirmation.",
        confirmationNumber: `CP-${portal.toUpperCase()}-${Date.now()}`,
        evidence: { portal, filledFields, resumeUpload, ...submitResult }
      };
    }

    return {
      status: "needs_user_info",
      message: submitResult.reason || "CareerPilot could not verify that the portal accepted the application.",
      evidence: { portal, filledFields, resumeUpload, ...submitResult }
    };
  } finally {
    await removeTempFile(resumePath);
  }
}

export async function runPortalAdapter(page, job, portal) {
  if (portal === "greenhouse" || portal === "lever") return runStructuredFormAdapter(page, job, portal);

  if (portal === "workday") {
    return {
      status: "needs_user_info",
      message: "Workday needs a logged-in browser profile and a Workday-specific multi-step adapter before automatic final submit.",
      evidence: { portal, reachedUrl: page.url() }
    };
  }

  if (portal === "linkedin") {
    return {
      status: "needs_user_info",
      message: "LinkedIn needs a connected logged-in browser session before CareerPilot can operate Easy Apply.",
      evidence: { portal, reachedUrl: page.url() }
    };
  }

  return runStructuredFormAdapter(page, job, portal || "company_portal");
}
