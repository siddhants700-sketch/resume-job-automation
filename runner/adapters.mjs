import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const confirmationPattern = /thank you for (?:applying|your application)|application (?:has been |was |successfully )?(?:submitted|received|sent)|received your application|your application has been sent|you (?:have )?applied|already applied/i;
const validationPattern = /required|can't be blank|cannot be blank|must be filled|please fill|please complete|invalid|missing/i;
const blockerPattern = /captcha|security check|verify|verification code|two[- ]?factor|one[- ]?time|authenticator|sso|single sign-on/i;
const loginPattern = /sign in|log in|login|password/i;
const sensitivePattern = /sponsor|authorization|authorized|visa|citizen|citizenship|disability|veteran|gender|race|ethnic|legal|terms|privacy|background check|criminal|conflict.? of interest|relatives?|related to/i;
const closedApplicationPattern = /no longer accepting|not accepting applications|applications are closed|posting has expired|job is no longer available|position has been filled|application deadline has passed|job posting is closed|this job has expired/i;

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

async function visibleCount(locator) {
  const count = await locator.count().catch(() => 0);
  if (!count) return 0;
  let visible = 0;
  for (let index = 0; index < Math.min(count, 20); index += 1) {
    if (await locator.nth(index).isVisible().catch(() => false)) visible += 1;
  }
  return visible;
}

async function blockingReason(page, text) {
  const pageText = text ?? (await bodyText(page));
  if (blockerPattern.test(pageText)) {
    return "The portal is asking for verification, CAPTCHA, SSO, or another security-controlled step.";
  }
  const passwordInputs = await visibleCount(page.locator("input[type='password'], input[name*='password' i], input[id*='password' i]"));
  if (passwordInputs && loginPattern.test(pageText)) {
    return "The portal requires a logged-in account or password step before CareerPilot can continue.";
  }
  return "";
}

function closedApplicationResult(page, portal, text) {
  if (!closedApplicationPattern.test(text || "")) return null;
  return {
    status: "failed",
    message: "This employer is no longer accepting applications for this job.",
    evidence: {
      portal,
      reachedUrl: page.url(),
      reason: "applications_closed",
      textSnippet: clean(text).slice(0, 900)
    }
  };
}

async function waitForUserHandoff(page, job, portal, reason) {
  if (!job.interactiveHandoff) return false;
  const timeoutMs = Number(job.handoffTimeoutMs || process.env.COMPANION_HANDOFF_TIMEOUT_MS || 300_000);
  const deadline = Date.now() + timeoutMs;
  console.log("companion.handoff.waiting", {
    portal,
    reason,
    reachedUrl: page.url(),
    timeoutSeconds: Math.round(timeoutMs / 1000)
  });
  await page.bringToFront().catch(() => null);

  while (Date.now() < deadline) {
    await page.waitForTimeout(5000);
    const nextText = await bodyText(page);
    const blocker = await blockingReason(page, nextText);
    if (!blocker) {
      console.log("companion.handoff.resolved", { portal, reachedUrl: page.url() });
      return true;
    }
  }

  console.log("companion.handoff.timeout", { portal, reachedUrl: page.url() });
  return false;
}

async function blockerResult(page, job, portal, reason, text, message = reason, extra = {}) {
  const resolved = await waitForUserHandoff(page, job, portal, reason);
  if (resolved) return null;
  return {
    status: "needs_user_info",
    message,
    evidence: handoff(portal, page, job, reason, text, extra)
  };
}

async function clickFirstVisible(page, candidates) {
  for (const candidate of candidates) {
    const locator = typeof candidate === "string" ? page.locator(candidate).first() : candidate.first();
    if (!(await locator.count().catch(() => 0))) continue;
    if (!(await locator.isVisible().catch(() => false))) continue;
    await Promise.all([
      page.waitForLoadState("domcontentloaded", { timeout: 12_000 }).catch(() => null),
      locator.click({ timeout: 7000 }).catch(() => null)
    ]);
    await page.waitForTimeout(1000);
    return true;
  }
  return false;
}

async function clickButtonLike(page, labelPattern) {
  return clickFirstVisible(page, [
    page.getByRole("button", { name: labelPattern }),
    page.getByRole("link", { name: labelPattern }),
    page.locator("button, a, input[type='button'], input[type='submit']").filter({ hasText: labelPattern })
  ]);
}

function hasConnectedAccount(job, provider) {
  return job.connectedAccounts?.[provider]?.status === "connected";
}

function portalFromUrl(url, fallback = "company_portal") {
  const text = String(url || "").toLowerCase();
  if (text.includes("workday") || text.includes("myworkdayjobs")) return "workday";
  if (text.includes("greenhouse")) return "greenhouse";
  if (text.includes("lever")) return "lever";
  if (text.includes("linkedin.com")) return "linkedin";
  return fallback;
}

function generatedPortalPassword(job, portal) {
  const seed = randomUUID().replace(/-/g, "").slice(0, 16);
  const company = clean(job.company || portal).replace(/[^A-Za-z0-9]/g, "").slice(0, 10) || "Career";
  return `CP!${company}${seed}a9`;
}

function handoff(portal, page, job, reason, text, extra = {}) {
  return {
    portal,
    reachedUrl: page.url(),
    textSnippet: clean(text || "").slice(0, 900),
    handoff: {
      kind: "portal_login",
      portal,
      url: page.url() || job.url || "",
      jobUrl: job.url || "",
      reason,
      actionLabel: "Yes, open sign-in"
    },
    ...extra
  };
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
    if (/cover letter|coverletter|photo|transcript/.test(meta) && !/resume|\bcv\b/.test(meta)) continue;
    if (!/resume|cv|file|upload|attach|pdf/.test(meta)) continue;
    const fileName = path.basename(resumePath);
    // The browser may return a new ElementHandle for the same DOM node.
    const alreadyUploaded = await input.evaluate((element, name) => element.dataset.careerpilotResume === name, fileName).catch(() => false);
    if (alreadyUploaded) return { uploaded: true };
    try { await input.setInputFiles(resumePath); } catch { continue; }
    const started = Date.now();
    while (Date.now() - started < 20000) {
      const state = await input.evaluate((element, name) => {
        const scope = element.closest("section, fieldset, .form-field, .field") || document.body;
        const visible = (el) => Boolean(el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden";
        const error = Array.from(scope.querySelectorAll("[role='alert'], .error, [aria-invalid='true']"))
          .filter(visible).map((el) => el.textContent || "").join(" ");
        const busy = Array.from(scope.querySelectorAll("[role='progressbar'], [aria-busy='true']")).some(visible)
          || /uploading|processing (?:your )?(?:resume|file)/i.test(scope.innerText || "");
        return { error: /upload|resume|file|format|size/i.test(error) ? error : "", busy,
          selected: element.isConnected && element.files?.[0]?.name === name,
          receipt: (scope.innerText || "").includes(name) };
      }, fileName).catch(() => null);
      if (state?.error) return { uploaded: false, reason: clean(state.error) };
      if (state && !state.busy && Date.now() - started >= 1200 && (state.selected || state.receipt)) {
        await input.evaluate((element, name) => { element.dataset.careerpilotResume = name; }, fileName).catch(() => null);
        return { uploaded: true };
      }
      await page.waitForTimeout(250);
    }
    return { uploaded: false, reason: "The resume upload did not finish processing." };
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

async function fillPortalAccountCreation(page, job, portal, filledFields) {
  const text = await bodyText(page);
  const passwordInputs = await page.locator("input[type='password'], input[name*='password' i], input[id*='password' i]").elementHandles().catch(() => []);
  if (!passwordInputs.length) return false;
  if (!/create account|register|new account|sign up|set password|choose a password|confirm password/i.test(text)) {
    if (/sign in|log in|login|password/i.test(text)) {
      return clickButtonLike(page, /create account|register|sign up|new account/i);
    }
    return false;
  }

  const common = await fillCommonFields(page, job.applicant);
  filledFields.push(...common);
  const email = applicantValue(job.applicant, "email");
  if (await fillFirst(page, ["input[type='email']", "input[name*='email' i]", "input[id*='email' i]", "input[autocomplete='email']"], email)) {
    filledFields.push({ field: `${portal}_account_email`, value: email });
  }

  const password = job.portalAccountPassword || job.portalCredentials?.password || generatedPortalPassword(job, portal);
  for (const input of passwordInputs.slice(0, 3)) {
    await input.fill(password).catch(() => null);
  }
  filledFields.push({
    field: `${portal}_account_password`,
    value: job.portalAccountPassword || job.portalCredentials?.password
      ? "Used your CareerPilot portal password (sent to your email)."
      : "Generated by CareerPilot for this portal account."
  });
  await clickButtonLike(page, /create account|register|continue|next|sign up/i);
  await page.waitForTimeout(1500);
  return true;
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
    let text = "";
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      text = await bodyText(page);
      if (confirmationPattern.test(text) || validationPattern.test(text)) break;
      await page.waitForTimeout(300);
    }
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
  const filledFields = [];
  try {
    let beforeText = await bodyText(page);
    const closedBefore = closedApplicationResult(page, portal, beforeText);
    if (closedBefore) return closedBefore;
    const createdBeforeEntry = await fillPortalAccountCreation(page, job, portal, filledFields);
    if (createdBeforeEntry) beforeText = await bodyText(page);
    const beforeBlocker = await blockingReason(page, beforeText);
    if (beforeBlocker) {
      const result = await blockerResult(page, job, portal, beforeBlocker, beforeText);
      if (result) return result;
    }

    await clickApplyEntry(page);
    let textAfterEntry = await bodyText(page);
    const closedAfterEntry = closedApplicationResult(page, portal, textAfterEntry);
    if (closedAfterEntry) return closedAfterEntry;
    const createdAccount = await fillPortalAccountCreation(page, job, portal, filledFields);
    if (createdAccount) {
      textAfterEntry = await bodyText(page);
      const accountBlocker = await blockingReason(page, textAfterEntry);
      if (accountBlocker) {
        const result = await blockerResult(page, job, portal, accountBlocker, textAfterEntry, accountBlocker, { filledFields });
        if (result) return result;
      }
    }
    const entryBlocker = await blockingReason(page, textAfterEntry);
    if (entryBlocker) {
      const result = await blockerResult(page, job, portal, entryBlocker, textAfterEntry);
      if (result) return result;
    }

    filledFields.push(
      ...(await fillCommonFields(page, job.applicant)),
      ...(await fillSelects(page)),
      ...(await fillUnknownTextQuestions(page, job.unknownQuestionFallback || "*"))
    );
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

async function clickLinkedInEasyApply(page) {
  return clickFirstVisible(page, [
    page.getByRole("button", { name: /easy apply/i }),
    page.locator("button[aria-label*='Easy Apply' i]").first(),
    page.locator("button.jobs-apply-button, button[data-control-name*='apply' i]").filter({ hasText: /easy apply/i }).first()
  ]);
}

async function openLinkedInExternalApply(page) {
  const beforeUrl = page.url();
  const popupPromise = page.waitForEvent("popup", { timeout: 8000 }).catch(() => null);
  const clicked = await clickFirstVisible(page, [
    page.getByRole("link", { name: /apply|company website|external/i }),
    page.getByRole("button", { name: /apply|company website|external/i }),
    page.locator("a[href*='externalApply' i], a[href*='apply' i], a[href*='career' i], button[data-control-name*='apply' i]").first()
  ]);
  if (!clicked) return null;

  const popup = await popupPromise;
  const targetPage = popup || page;
  await targetPage.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => null);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const reachedUrl = targetPage.url();
    if (reachedUrl !== beforeUrl && portalFromUrl(reachedUrl, "company_portal") !== "linkedin") return targetPage;
    await targetPage.waitForTimeout(1000);
  }
  return null;
}

async function runExternalApplyFallback(page, job, startedFromUrl) {
  const portal = portalFromUrl(page.url(), "company_portal");
  const result =
    portal === "workday"
      ? await runWorkdayAdapter(page, job)
      : portal === "greenhouse" || portal === "lever"
        ? await runStructuredFormAdapter(page, job, portal)
        : await runStructuredFormAdapter(page, job, "company_portal");
  return {
    ...result,
    message: result.status === "submitted" ? result.message : result.message || "CareerPilot opened the employer portal and filled what it could.",
    evidence: {
      startedFromLinkedIn: startedFromUrl,
      ...(result.evidence || {})
    }
  };
}

async function fillLinkedInEasyApplyStep(page, job, resumePath) {
  const filledFields = [
    ...(await fillCommonFields(page, job.applicant)),
    ...(await fillSelects(page)),
    ...(await fillUnknownTextQuestions(page, job.unknownQuestionFallback || "*"))
  ];
  const resumeUpload = await uploadResume(page, resumePath);
  if (resumeUpload.uploaded) filledFields.push({ field: "resume", value: job.resume?.fileName || "generated resume PDF" });
  return { filledFields, resumeUpload };
}

async function runLinkedInAdapter(page, job) {
  if (!hasConnectedAccount(job, "linkedin")) {
    return {
      status: "needs_user_info",
      message: "Connect LinkedIn in CareerPilot before LinkedIn jobs can enter an automation batch.",
      evidence: { portal: "linkedin", reachedUrl: page.url() }
    };
  }

  const resumePath = await writeResumeTempFile(job);
  const allFilledFields = [];
  let resumeUpload = { uploaded: false, reason: "Resume has not been uploaded yet." };

  try {
    const initialText = await bodyText(page);
    const closedInitial = closedApplicationResult(page, "linkedin", initialText);
    if (closedInitial) return closedInitial;
    const initialBlocker = await blockingReason(page, initialText);
    if (initialBlocker) {
      const result = await blockerResult(
        page,
        job,
        "linkedin",
        initialBlocker,
        initialText,
        "LinkedIn needs a quick sign-in handoff before CareerPilot can retry this Easy Apply job.",
        { connectedAccount: job.connectedAccounts?.linkedin ?? null }
      );
      if (result) return result;
    }

    if (/already applied|application submitted|you applied/i.test(initialText)) {
      return {
        status: "submitted",
        message: "LinkedIn reports this job is already applied, so CareerPilot recorded the external status without resubmitting.",
        confirmationNumber: `CP-LINKEDIN-ALREADY-${Date.now()}`,
        evidence: { portal: "linkedin", reachedUrl: page.url(), confirmationText: clean(initialText).slice(0, 500) }
      };
    }

    const linkedInUrl = page.url();
    const opened = await clickLinkedInEasyApply(page);
    if (!opened) {
      const externalPage = await openLinkedInExternalApply(page);
      if (externalPage) return runExternalApplyFallback(externalPage, job, linkedInUrl);
      return {
        status: "needs_user_info",
        message: "CareerPilot could not find a LinkedIn Easy Apply or external Apply button on this job.",
        evidence: {
          portal: "linkedin",
          reachedUrl: page.url(),
          textSnippet: clean(initialText).slice(0, 900),
          handoff: {
            kind: "portal_login",
            portal: "linkedin",
            url: page.url(),
            jobUrl: job.url || "",
            reason: "No apply control was visible on the LinkedIn page.",
            actionLabel: "Open LinkedIn job"
          }
        }
      };
    }

    for (let step = 0; step < 9; step += 1) {
      const stepText = await bodyText(page);
      const closedStep = closedApplicationResult(page, "linkedin", stepText);
      if (closedStep) return closedStep;
      const stepBlocker = await blockingReason(page, stepText);
      if (stepBlocker) {
        const result = await blockerResult(page, job, "linkedin", stepBlocker, stepText, stepBlocker, { filledFields: allFilledFields, resumeUpload });
        if (result) return result;
      }

      if (confirmationPattern.test(stepText)) {
        return {
          status: "submitted",
          message: "CareerPilot verified LinkedIn application confirmation.",
          confirmationNumber: `CP-LINKEDIN-${Date.now()}`,
          evidence: { portal: "linkedin", reachedUrl: page.url(), confirmationText: clean(stepText).slice(0, 500), filledFields: allFilledFields, resumeUpload }
        };
      }

      const stepResult = await fillLinkedInEasyApplyStep(page, job, resumePath);
      allFilledFields.push(...stepResult.filledFields);
      if (stepResult.resumeUpload.uploaded) resumeUpload = stepResult.resumeUpload;

      const blockers = await findBlockingRequiredFields(page);
      const finalSubmitVisible = await visibleCount(page.getByRole("button", { name: /submit application|submit/i }));
      if (blockers.length && finalSubmitVisible) {
        return {
          status: "needs_user_info",
          message: `LinkedIn still has ${blockers.length} required field${blockers.length === 1 ? "" : "s"} that need user input.`,
          evidence: { portal: "linkedin", reachedUrl: page.url(), blockers, filledFields: allFilledFields, resumeUpload }
        };
      }

      if (finalSubmitVisible) {
        if (process.env.RUNNER_SUBMIT_APPLICATIONS === "false") {
          return {
            status: "needs_user_info",
            message: "Runner filled LinkedIn Easy Apply but RUNNER_SUBMIT_APPLICATIONS=false, so final submit was not clicked.",
            evidence: { portal: "linkedin", reachedUrl: page.url(), filledFields: allFilledFields, resumeUpload }
          };
        }
        const submitResult = await submitAndVerify(page);
        if (submitResult.submitted) {
          return {
            status: "submitted",
            message: "CareerPilot submitted the LinkedIn Easy Apply application and verified confirmation.",
            confirmationNumber: `CP-LINKEDIN-${Date.now()}`,
            evidence: { portal: "linkedin", filledFields: allFilledFields, resumeUpload, ...submitResult }
          };
        }
        return {
          status: "needs_user_info",
          message: submitResult.reason || "LinkedIn did not show a verified confirmation after submit.",
          evidence: { portal: "linkedin", filledFields: allFilledFields, resumeUpload, ...submitResult }
        };
      }

      const moved = await clickButtonLike(page, /next|review|continue/i);
      if (!moved) {
        return {
          status: "needs_user_info",
          message: "LinkedIn Easy Apply did not expose a next, review, or submit button CareerPilot could safely click.",
          evidence: { portal: "linkedin", reachedUrl: page.url(), filledFields: allFilledFields, resumeUpload, textSnippet: clean(stepText).slice(0, 900) }
        };
      }
    }

    return {
      status: "needs_user_info",
      message: "LinkedIn Easy Apply had more steps than CareerPilot could safely complete in one run.",
      evidence: { portal: "linkedin", reachedUrl: page.url(), filledFields: allFilledFields, resumeUpload }
    };
  } finally {
    await removeTempFile(resumePath);
  }
}

async function clickWorkdayEntry(page) {
  return clickFirstVisible(page, [
    page.getByRole("button", { name: /apply/i }),
    page.getByRole("link", { name: /apply/i }),
    page.getByRole("button", { name: /apply manually/i }),
    page.getByRole("link", { name: /apply manually/i }),
    page.locator("a[href*='apply'], button[data-automation-id*='apply' i]").first()
  ]);
}

async function fillWorkdayAccountCreation(page, job, filledFields) {
  const pageText = await bodyText(page);
  const hasPassword = await visibleCount(page.locator("input[type='password'], input[name*='password' i], input[id*='password' i]"));
  if (!hasPassword) return false;
  if (!/create account|register|new account|sign up/i.test(pageText) && /sign in|log in|login/i.test(pageText)) {
    return clickButtonLike(page, /create account|register|sign up/i);
  }
  if (!/create account|register|new account|sign up/i.test(pageText)) return false;

  const email = applicantValue(job.applicant, "email");
  await fillFirst(page, ["input[type='email']", "input[name*='email' i]", "input[id*='email' i]"], email);
  if (email) filledFields.push({ field: "workday_account_email", value: email });

  const password = job.portalAccountPassword || job.portalCredentials?.password || generatedPortalPassword(job, "workday");
  const passwordInputs = await page.locator("input[type='password'], input[name*='password' i], input[id*='password' i]").elementHandles().catch(() => []);
  for (const input of passwordInputs.slice(0, 3)) {
    await input.fill(password).catch(() => null);
  }
  filledFields.push({
    field: "workday_account_password",
    value: job.portalAccountPassword || job.portalCredentials?.password
      ? "Used your CareerPilot portal password (sent to your email)."
      : "Generated by CareerPilot for this portal account."
  });
  await clickButtonLike(page, /create account|register|continue|next|sign up/i);
  await page.waitForTimeout(1500);
  return true;
}

async function runWorkdayAdapter(page, job) {
  const resumePath = await writeResumeTempFile(job);
  const filledFields = [];
  let resumeUpload = { uploaded: false, reason: "Resume has not been uploaded yet." };

  try {
    await clickWorkdayEntry(page);

    for (let step = 0; step < 14; step += 1) {
      const text = await bodyText(page);
      const closed = closedApplicationResult(page, "workday", text);
      if (closed) return closed;
      if (/already applied|application submitted|application received/i.test(text)) {
        return {
          status: "submitted",
          message: "Workday reports this job is already applied, so CareerPilot recorded the external status without resubmitting.",
          confirmationNumber: `CP-WORKDAY-ALREADY-${Date.now()}`,
          evidence: { portal: "workday", reachedUrl: page.url(), confirmationText: clean(text).slice(0, 500), filledFields, resumeUpload }
        };
      }

      const createdAccount = await fillWorkdayAccountCreation(page, job, filledFields);
      if (createdAccount) continue;

      const blocker = await blockingReason(page, text);
      if (blocker) {
        const result = await blockerResult(page, job, "workday", blocker, text, blocker, { filledFields, resumeUpload });
        if (result) return result;
      }

      filledFields.push(
        ...(await fillCommonFields(page, job.applicant)),
        ...(await fillSelects(page)),
        ...(await fillUnknownTextQuestions(page, job.unknownQuestionFallback || "*"))
      );
      const upload = await uploadResume(page, resumePath);
      if (upload.uploaded) {
        resumeUpload = upload;
        filledFields.push({ field: "resume", value: job.resume?.fileName || "generated resume PDF" });
      }

      const submitVisible = await visibleCount(page.getByRole("button", { name: /submit|send application/i }));
      if (submitVisible) {
        const blockers = await findBlockingRequiredFields(page);
        if (blockers.length) {
          return {
            status: "needs_user_info",
            message: `Workday still has ${blockers.length} required field${blockers.length === 1 ? "" : "s"} that need user input.`,
            evidence: { portal: "workday", reachedUrl: page.url(), blockers, filledFields, resumeUpload }
          };
        }
        if (!resumeUpload.uploaded) {
          return {
            status: "needs_user_info",
            message: resumeUpload.reason || "CareerPilot could not attach the generated resume in Workday.",
            evidence: { portal: "workday", reachedUrl: page.url(), filledFields, resumeUpload }
          };
        }
        if (process.env.RUNNER_SUBMIT_APPLICATIONS === "false") {
          return {
            status: "needs_user_info",
            message: "Runner filled Workday but RUNNER_SUBMIT_APPLICATIONS=false, so final submit was not clicked.",
            evidence: { portal: "workday", reachedUrl: page.url(), filledFields, resumeUpload }
          };
        }
        const submitResult = await submitAndVerify(page);
        if (submitResult.submitted) {
          return {
            status: "submitted",
            message: "CareerPilot submitted the Workday application and verified confirmation.",
            confirmationNumber: `CP-WORKDAY-${Date.now()}`,
            evidence: { portal: "workday", filledFields, resumeUpload, ...submitResult }
          };
        }
        return {
          status: "needs_user_info",
          message: submitResult.reason || "Workday did not show a verified confirmation after submit.",
          evidence: { portal: "workday", filledFields, resumeUpload, ...submitResult }
        };
      }

      const moved = await clickButtonLike(page, /save and continue|next|continue|review|apply manually|create account/i);
      if (!moved) {
        return {
          status: "needs_user_info",
          message: "Workday did not expose another step CareerPilot could safely click.",
          evidence: { portal: "workday", reachedUrl: page.url(), filledFields, resumeUpload, textSnippet: clean(text).slice(0, 900) }
        };
      }
    }

    return {
      status: "needs_user_info",
      message: "Workday had more steps than CareerPilot could safely complete in one run.",
      evidence: { portal: "workday", reachedUrl: page.url(), filledFields, resumeUpload }
    };
  } finally {
    await removeTempFile(resumePath);
  }
}

export async function runPortalAdapter(page, job, portal) {
  if (portal === "greenhouse" || portal === "lever") return runStructuredFormAdapter(page, job, portal);

  if (portal === "workday") {
    return runWorkdayAdapter(page, job);
  }

  if (portal === "linkedin") {
    return runLinkedInAdapter(page, job);
  }

  return runStructuredFormAdapter(page, job, portal || "company_portal");
}
